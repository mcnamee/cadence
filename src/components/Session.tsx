import { useState } from 'react';
import type { SessionLog } from '../engine/log';
import { formatDuration, formatClock } from '../engine/dates';
import { weightForExercise, type GeneratedSession } from '../engine/session';
import { formatKg } from '../engine/weights';
import type { WeekDay } from '../engine/schedule';
import { WEEKDAYS_LONG } from '../engine/dates';
import { prescription } from '../lib/format';
import { Icon } from './icons';
import { IllustrationCard, IllustrationThumb } from './Illustration';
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

/** Exercise list for the overview sheet and day sheets. */
export function ExerciseList({ session, overrideKg, expandable = true }: { session: GeneratedSession; overrideKg?: number | null; expandable?: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  const base = overrideKg ?? session.weightCtx.baseKg;

  if (session.kind !== 'strength') {
    const rows = session.steps.filter((s) => s.type === 'timed');
    return (
      <Group>
        {rows.map((s, i) => (
          <div key={i} className="row-sep flex min-h-tap items-center justify-between gap-3 px-4 py-[11px]">
            <span className="text-body">{s.type === 'timed' ? s.label : ''}</span>
            <span className="tnum text-subhead text-label-2">{s.type === 'timed' ? formatClock(s.sec) : ''}</span>
          </div>
        ))}
      </Group>
    );
  }
  return (
    <Group>
      {session.exercises.map((ex, i) => {
        const kg = weightForExercise(ex, session.weightCtx, base).kg;
        const isOpen = open === i;
        return (
          <div key={ex.exerciseId} className="row-sep" style={{ ['--sep-left' as string]: '16px' }}>
            <button type="button" disabled={!expandable} aria-expanded={expandable ? isOpen : undefined} onClick={() => setOpen(isOpen ? null : i)} className="flex w-full items-start gap-3 px-4 py-[11px] text-left active:bg-fill-2">
              <span className="tnum mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-fill-3 text-footnote font-semibold text-label-2">{i + 1}</span>
              <IllustrationThumb exerciseId={ex.exerciseId} name={ex.name} />
              <span className="min-w-0 flex-1">
                <span className="block text-body font-medium">{ex.name}</span>
                <span className="block text-subhead text-label-2">{prescription(ex, kg)}</span>
              </span>
              {expandable && <Icon name="chevron-down" size={16} className={cx('mt-1 text-label-3 transition-transform', isOpen && 'rotate-180')} />}
            </button>
            {isOpen && (
              <ul className="space-y-1 px-4 pb-3 pl-[52px] text-subhead text-label-2">
                {ex.cues.map((c) => <li key={c} className="list-disc ml-4">{c}</li>)}
              </ul>
            )}
            {isOpen && (
              <div className="px-4 pb-3"><IllustrationCard exerciseId={ex.exerciseId} name={ex.name} defaultOpen /></div>
            )}
          </div>
        );
      })}
    </Group>
  );
}

export function SessionSummary({ log }: { log: SessionLog }) {
  return (
    <div>
      <p className="text-subhead text-label-2">{formatDuration(log.durationSec)} {'·'} {log.completed ? 'finished' : `${log.unitsDone} of ${log.unitsTotal} ${log.unitLabel}`}</p>
      {log.rating && <p className="mt-1 text-subhead text-label-2">Felt: {log.rating === 'too_easy' ? 'too easy' : log.rating === 'too_hard' ? 'too hard' : 'just right'}</p>}
      {log.exercises.length > 0 && (
        <Group className="mt-4">
          {log.exercises.map((e) => (
            <div key={e.exerciseId} className="row-sep px-4 py-[11px]">
              <div className="text-body font-medium">{e.name}{e.weightKg !== null && e.usesWeight ? ` · ${formatKg(e.weightKg)} kg` : ''}</div>
              <div className="tnum text-subhead text-label-2">
                {e.sets.map((s) => (s.skipped ? 'skipped' : s.seconds !== undefined ? `${s.seconds} s` : `${s.reps} reps`)).join('  ·  ')}
              </div>
            </div>
          ))}
        </Group>
      )}
      {log.weightOverridden && <p className="mt-3 text-footnote text-label-2">Done at a different weight for today only, so it isn{'’'}t used for weight progression.</p>}
    </div>
  );
}
