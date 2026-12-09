import { formatClock } from '../engine/dates';
import { neighborFor } from '../engine/equipment';
import { exerciseById } from '../engine/program';
import { weightForExercise, type GeneratedSession, type PlannedExercise } from '../engine/session';
import type { Equipment } from '../engine/types';
import { prescription } from '../lib/format';
import { rirText } from '../player/views';
import { useEffect, useRef, useState } from 'react';
import { Icon } from './icons';
import { IllustrationDetail } from './Illustration';
import { Group, Sheet } from './ui';

/** What the detail sheet is asked to explain. Everything but the id is optional context from the list it came from. */
export interface DetailSubject {
  exerciseId: string;
  /** Strength exercise as planned (sets, reps, weight, RIR). */
  planned?: PlannedExercise;
  kg?: number | null;
  /** Timed segment context (cardio, recovery, warm-up). */
  label?: string;
  durationText?: string;
  /** Free-text line, e.g. what was done in a finished session. */
  note?: string;
}

const DEFAULT_EQ: Equipment = { dumbbells: true, bike: true };

/** Builds the subject for a planned strength exercise of a generated session. */
export function subjectForPlanned(session: GeneratedSession, ex: PlannedExercise, overrideKg?: number | null): DetailSubject {
  return { exerciseId: ex.exerciseId, planned: ex, kg: weightForExercise(ex, session.weightCtx, overrideKg ?? session.weightCtx.baseKg).kg };
}

/** One reusable sheet explaining an exercise: picture, prescription, form cues, safety and alternatives.
 *  Alternatives are links: tapping one shows that exercise's explainer in the same sheet, with a Back button. */
export function ExerciseDetailSheet({ subject, equipment = DEFAULT_EQ, onClose }: { subject: DetailSubject | null; equipment?: Equipment; onClose: () => void }) {
  // Alternatives the user has drilled into, newest last. Cleared whenever the sheet opens on a new subject.
  const [trail, setTrail] = useState<string[]>([]);
  useEffect(() => { setTrail([]); }, [subject]);
  const topRef = useRef<HTMLDivElement>(null);
  // Moving between an exercise and its alternatives starts the new explainer at the top.
  useEffect(() => { topRef.current?.scrollIntoView?.({ block: 'start' }); }, [trail]);

  const viewingId = trail.length ? trail[trail.length - 1] : subject?.exerciseId;
  const ex = viewingId ? exerciseById[viewingId] : null;
  const isAlt = trail.length > 0;
  const backTo = isAlt ? exerciseById[trail.length > 1 ? trail[trail.length - 2] : subject!.exerciseId]?.name : null;
  const open = !!subject && !!ex;
  const easier = ex ? neighborFor(ex.id, 'easier', equipment) : null;
  const harder = ex ? neighborFor(ex.id, 'harder', equipment) : null;
  // The planned prescription only applies to the exercise in the session, not to an alternative being browsed.
  const p = isAlt ? undefined : subject?.planned;
  const altRow = (kind: 'Easier' | 'Harder', id: string) => (
    <button
      type="button" onClick={() => setTrail((t) => [...t, id])}
      aria-label={`${kind} alternative: ${exerciseById[id].name}. Show how to do it.`}
      className="row-sep flex min-h-tap w-full items-center justify-between gap-3 px-4 py-[11px] text-left active:bg-fill-2"
    >
      <span className="text-subhead text-label-2">{kind}</span>
      <span className="flex min-w-0 items-center gap-1.5 text-body text-accent">
        <span className="truncate">{exerciseById[id].name}</span>
        <Icon name="chevron-right" size={16} className="shrink-0 text-label-3" />
      </span>
    </button>
  );
  return (
    <Sheet open={open} onClose={onClose} title={ex?.name ?? 'Exercise'} hideTitle z="z-[65]">
      {subject && ex && (
        <div className="pb-4" data-testid="exercise-detail" ref={topRef}>
          {isAlt && (
            <button type="button" onClick={() => setTrail((t) => t.slice(0, -1))} className="-ml-1 mb-2 flex min-h-tap items-center gap-1 text-body text-accent">
              <Icon name="chevron-left" size={18} />Back to {backTo}
            </button>
          )}
          {isAlt && <p className="text-footnote font-semibold uppercase text-label-2">Alternative</p>}
          <h2 className="text-title-1">{ex.name}</h2>
          <div className="mt-3"><IllustrationDetail exerciseId={ex.id} name={ex.name} /></div>

          <div className="mt-4 space-y-0.5" data-testid="exercise-prescription">
            {p && <p className="text-headline">{prescription(p, subject.kg ?? null)}</p>}
            {p && p.type === 'reps' && <p className="text-subhead text-label-2">{rirText(p)}</p>}
            {!p && !isAlt && (subject.label || subject.durationText) && (
              <p className="text-headline">{[subject.label, subject.durationText].filter(Boolean).join(' · ')}</p>
            )}
            {!p && ex.type === 'reps' && ex.reps && (isAlt || !ex.usesWeight) && (
              <p className="text-subhead text-label-2">{ex.reps.min}{'–'}{ex.reps.max} reps{ex.perSide ? ' each side' : ''} {'·'} {ex.usesWeight ? 'Dumbbells' : 'Bodyweight'}</p>
            )}
            {isAlt && <p className="text-subhead text-label-2">Swap it in for any set: same rest, same effort.</p>}
            {!isAlt && subject.note && <p className="text-subhead text-label-2">{subject.note}</p>}
          </div>

          <h3 className="mt-5 text-footnote uppercase text-label-2">Form cues</h3>
          <ul className="mt-1.5 space-y-1.5 text-body">
            {ex.cues.map((c) => <li key={c} className="ml-5 list-disc">{c}</li>)}
          </ul>

          {ex.safety && (
            <>
              <h3 className="mt-5 text-footnote uppercase text-label-2">Safety</h3>
              <p className="mt-1.5 text-subhead text-label-2">{ex.safety}</p>
            </>
          )}

          {(easier || harder) && (
            <>
              <h3 className="mt-5 text-footnote uppercase text-label-2">Alternatives</h3>
              <Group className="mt-1.5">
                {easier && altRow('Easier', easier)}
                {harder && altRow('Harder', harder)}
              </Group>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}

export const durationText = (sec: number) => formatClock(sec);
