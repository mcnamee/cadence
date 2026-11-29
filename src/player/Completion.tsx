import { useMemo, useState } from 'react';
import { formatDuration } from '../engine/dates';
import { exerciseById } from '../engine/program';
import type { Rating } from '../engine/types';
import { Icon } from '../components/icons';
import { Button, cx, Segmented, Stepper } from '../components/ui';
import { SpeedStripes, Wordmark } from '../components/Brand';
import { formatKg } from '../engine/weights';
import { buildLog, elapsedMs, setReps, unitsOf, weightFor, type PlayerState } from './machine';
import { computeStreak } from '../engine/streak';
import { countsAsSession, type SessionLog } from '../engine/log';

const OPTIONS: Array<{ id: Rating; label: string }> = [
  { id: 'too_easy', label: 'Too easy' }, { id: 'just_right', label: 'Just right' }, { id: 'too_hard', label: 'Too hard' },
];
const MILESTONES = [7, 30, 100];

export function Completion({
  s, setState, sessions, daysPerWeek, today, onSave,
}: {
  s: PlayerState; setState: (s: PlayerState) => void; sessions: SessionLog[]; daysPerWeek: number; today: string;
  onSave: (log: SessionLog) => void;
}) {
  const [rating, setRating] = useState<Rating | null>(null);
  const [per, setPer] = useState<Record<number, Rating | null>>({});
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const u = unitsOf(s);
  const early = s.endedEarly;
  const preview = useMemo(() => buildLog(s, rating, per), [s, rating, per]);
  const total = sessions.filter(countsAsSession).length + (countsAsSession(preview) ? 1 : 0);
  const streak = useMemo(() => computeStreak([...sessions, preview], daysPerWeek, today).current, [sessions, preview, daysPerWeek, today]);
  const milestone = !s.bonus && !early && MILESTONES.includes(total);
  const title = milestone ? `That’s ${total} sessions. Proper habit.` : early ? 'Session logged' : 'Session done';
  const meta = early ? `${formatDuration(elapsedMs(s, s.finishedAt ?? Date.now()) / 1000)} · ${u.done} of ${u.total} ${u.label}` : `${formatDuration(elapsedMs(s, s.finishedAt ?? Date.now()) / 1000)} · ${s.session.kind === 'strength' ? `${s.session.exercises.length} exercises` : s.session.name}`;

  const choose = (r: Rating) => setRating(r);
  const save = (withFeedback: boolean) => onSave(buildLog(s, withFeedback ? rating : null, withFeedback ? per : {}));

  // editable sets (strength only)
  const sets = s.session.steps.map((st, i) => ({ st, i })).filter(({ st, i }) => st.type === 'work' && s.entries[i] && !s.entries[i].skipped);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-[calc(env(safe-area-inset-top)+24px)] text-center">
        <SpeedStripes n={7} animate className="mb-4" />
        <div className="anim-pulse mx-auto grid size-[72px] place-items-center rounded-full bg-accent-soft text-accent">
          <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path className="anim-check" d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </div>
        <h1 className="mt-4 text-title-1">{title}</h1>
        <p className="mt-1 text-subhead text-label-2">{meta}</p>
        {!s.bonus && streak >= 2 && countsAsSession(preview) && (
          <p className="mt-2 inline-flex items-center gap-1.5 text-callout text-accent"><Icon name="fire" solid size={18} />{streak}-day streak</p>
        )}
        <div className="mt-6 flex justify-center opacity-60"><Wordmark height={14} /></div>

        <h2 className="mt-8 text-left text-headline">How did that feel?</h2>
        <div role="radiogroup" aria-label="How did that feel?" className="mt-2 grid grid-cols-3 gap-2">
          {OPTIONS.map((o) => (
            <button
              key={o.id} type="button" role="radio" aria-checked={rating === o.id} onClick={() => choose(o.id)}
              className={cx('h-[64px] rounded-btn text-callout font-medium active:scale-[0.97] transition', rating === o.id ? 'bg-accent font-semibold text-on-accent' : 'bg-fill-3 text-label')}
            >
              {o.label}
            </button>
          ))}
        </div>

        {s.session.kind === 'strength' && preview.exercises.length > 0 && (
          <div className="mt-4 text-left">
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-tap w-full items-center justify-between text-body">
              Fine-tune by exercise
              <Icon name="chevron-down" size={18} className={cx('text-label-2 transition-transform', open && 'rotate-180')} />
            </button>
            {open && (
              <div className="space-y-4 rounded-card bg-surface p-4">
                {s.session.exercises.map((ex, exIdx) => {
                  const le = preview.exercises.find((e) => e.exerciseId === ex.exerciseId);
                  if (!le) return null;
                  const kg = weightFor(s, ex);
                  const stepsOfEx = sets.filter(({ st }) => st.type === 'work' && st.ex === exIdx);
                  return (
                    <div key={ex.exerciseId} className="border-b border-separator pb-4 last:border-0 last:pb-0">
                      <div className="text-body font-medium">{ex.name}{ex.usesWeight && kg !== null ? ` · ${formatKg(kg)} kg` : ''}</div>
                      <div className="mt-2 flex flex-wrap gap-2" aria-label={`${ex.name} sets`}>
                        {stepsOfEx.map(({ i }, n) => {
                          const e = s.entries[i];
                          const val = e.reps !== undefined ? `${e.reps}` : `${e.seconds} s`;
                          return (
                            <button
                              key={i} type="button" disabled={e.reps === undefined} onClick={() => setEditing(editing === i ? null : i)}
                              aria-label={`Set ${n + 1}: ${val}${e.reps !== undefined ? ' reps. Tap to edit.' : ''}`}
                              className={cx('tnum h-9 min-w-[44px] rounded-sm px-3 text-callout', editing === i ? 'bg-accent text-on-accent' : 'bg-fill-3')}
                            >
                              {val}
                            </button>
                          );
                        })}
                      </div>
                      {editing !== null && s.session.steps[editing]?.type === 'work' && (s.session.steps[editing] as { ex: number }).ex === exIdx && s.entries[editing]?.reps !== undefined && (
                        <Stepper
                          className="mt-3 justify-between" label="Reps" display={`${s.entries[editing].reps} reps`}
                          onDec={() => setState(setReps(s, editing, (s.entries[editing].reps ?? 0) - 1))}
                          onInc={() => setState(setReps(s, editing, (s.entries[editing].reps ?? 0) + 1))}
                          decDisabled={(s.entries[editing].reps ?? 0) <= 0}
                          incDisabled={(s.entries[editing].reps ?? 0) >= exerciseById[ex.exerciseId].reps!.max + 5}
                        />
                      )}
                      <div className="mt-3">
                        <Segmented
                          label={`${ex.name} feel`} options={['too_easy', 'just_right', 'too_hard'] as const}
                          value={(per[exIdx] ?? rating ?? null) as Rating | null}
                          labelFor={(v) => (v === 'too_easy' ? 'Easy' : v === 'just_right' ? 'Right' : 'Hard')}
                          onChange={(v) => setPer({ ...per, [exIdx]: v })}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-2">
        <Button variant="primary" onClick={() => save(true)}>Save</Button>
        <Button variant="plain" className="mx-auto mt-1 flex" onClick={() => save(false)}>Skip feedback</Button>
      </div>
    </div>
  );
}
