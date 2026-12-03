import { mondayOf, WEEKDAYS_LONG, weekdayIndex } from '../engine/dates';
import { generateSession } from '../engine/session';
import { templateTitle, useDerived } from '../state/derive';
import { useStore } from '../state/store';
import { ExerciseList } from './Session';
import { Sheet } from './ui';

/** Read-only look at an upcoming session (from "Up next" / the rest-day card). Rows open exercise details. */
export function DayPreviewSheet({ day, onClose }: { day: { key: string; templateId: string } | null; onClose: () => void }) {
  const { settings, progress, today } = useStore();
  const d = useDerived();
  if (!day) return null;
  const week = d.week + (mondayOf(day.key) === mondayOf(today) ? 0 : 1);
  const session = generateSession(day.templateId, { settings, progress, week });
  const { title } = templateTitle(day.templateId, settings.equipment);
  return (
    <Sheet open onClose={onClose} title={title}>
      <div className="pb-4" data-testid="day-preview">
        <p className="text-subhead text-label-2">
          {session.kind === 'strength' ? 'Strength' : session.kind === 'bike' ? 'Cardio' : 'Recovery'} {'\u00b7'} {session.lengthMin} min {'\u00b7'} Coming up {WEEKDAYS_LONG[weekdayIndex(day.key)]}
        </p>
        <div className="mt-3"><ExerciseList session={session} /></div>
        <p className="px-1 pt-2 text-footnote text-label-2">Tap an exercise for the picture and form cues.</p>
      </div>
    </Sheet>
  );
}
