import { formatClock } from '../engine/dates';
import { neighborFor } from '../engine/equipment';
import { exerciseById } from '../engine/program';
import { weightForExercise, type GeneratedSession, type PlannedExercise } from '../engine/session';
import type { Equipment } from '../engine/types';
import { prescription } from '../lib/format';
import { rirText } from '../player/views';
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

/** One reusable sheet explaining an exercise: picture, prescription, form cues, safety and alternatives. */
export function ExerciseDetailSheet({ subject, equipment = DEFAULT_EQ, onClose }: { subject: DetailSubject | null; equipment?: Equipment; onClose: () => void }) {
  const ex = subject ? exerciseById[subject.exerciseId] : null;
  const open = !!subject && !!ex;
  const easier = ex ? neighborFor(ex.id, 'easier', equipment) : null;
  const harder = ex ? neighborFor(ex.id, 'harder', equipment) : null;
  const p = subject?.planned;
  return (
    <Sheet open={open} onClose={onClose} title={ex?.name ?? 'Exercise'} hideTitle z="z-[65]">
      {subject && ex && (
        <div className="pb-4" data-testid="exercise-detail">
          <h2 className="text-title-1">{ex.name}</h2>
          <div className="mt-3"><IllustrationDetail exerciseId={ex.id} name={ex.name} /></div>

          <div className="mt-4 space-y-0.5" data-testid="exercise-prescription">
            {p && <p className="text-headline">{prescription(p, subject.kg ?? null)}</p>}
            {p && p.type === 'reps' && <p className="text-subhead text-label-2">{rirText(p)}</p>}
            {!p && (subject.label || subject.durationText) && (
              <p className="text-headline">{[subject.label, subject.durationText].filter(Boolean).join(' · ')}</p>
            )}
            {!p && !ex.usesWeight && ex.type === 'reps' && ex.reps && <p className="text-subhead text-label-2">{ex.reps.min}{'–'}{ex.reps.max} reps{ex.perSide ? ' each side' : ''} {'·'} Bodyweight</p>}
            {subject.note && <p className="text-subhead text-label-2">{subject.note}</p>}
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
                {easier && <div className="row-sep flex items-center justify-between gap-3 px-4 py-[11px]"><span className="text-subhead text-label-2">Easier</span><span className="text-body">{exerciseById[easier].name}</span></div>}
                {harder && <div className="row-sep flex items-center justify-between gap-3 px-4 py-[11px]"><span className="text-subhead text-label-2">Harder</span><span className="text-body">{exerciseById[harder].name}</span></div>}
              </Group>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}

export const durationText = (sec: number) => formatClock(sec);
