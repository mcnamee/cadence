import { useCallback, useState, type ReactNode } from 'react';
import type { GeneratedSession } from '../engine/session';
import { Alert } from '../components/ui';
import { unlockAudio } from '../lib/audio';
import { lastRepsFor, setOverride, startPlayer } from '../player/machine';
import { weightForExercise } from '../engine/session';
import { useStore } from './store';

/** Starts the player for a session. Shows the one-time sprint screening alert first when needed. */
export function useStartSession(openPlayer: () => void): [(session: GeneratedSession, bonus?: boolean, overrideKg?: number | null) => void, ReactNode] {
  const store = useStore();
  const [pending, setPending] = useState<{ session: GeneratedSession; bonus: boolean; overrideKg: number | null } | null>(null);

  const go = useCallback((session: GeneratedSession, bonus: boolean, overrideKg: number | null) => {
    unlockAudio();
    const base = overrideKg ?? session.weightCtx.baseKg;
    const last = lastRepsFor(session, store.sessions, (ex) => weightForExercise(ex, session.weightCtx, base).kg);
    let st = startPlayer(session, Date.now(), bonus, last);
    if (overrideKg !== null && overrideKg !== session.weightCtx.baseKg) st = setOverride(st, overrideKg);
    store.setActive(st);
    openPlayer();
  }, [store, openPlayer]);

  const begin = useCallback((session: GeneratedSession, bonus = false, overrideKg: number | null = null) => {
    if (session.hasSprint && !store.ui.sprintAck) { setPending({ session, bonus, overrideKg }); return; }
    go(session, bonus, overrideKg);
  }, [store.ui.sprintAck, go]);

  const alert = (
    <Alert
      open={!!pending} title="Before your first sprint"
      message="All-out sprints are hard. Skip them and see a doctor first if you have heart disease, chest pain on exertion, uncontrolled blood pressure or dizziness."
      onClose={() => setPending(null)}
      buttons={[
        { label: 'Not today', onPress: () => setPending(null) },
        { label: 'I’m good to go', style: 'bold', onPress: () => { const p = pending; setPending(null); store.setUi({ sprintAck: true }); if (p) go(p.session, p.bonus, p.overrideKg); } },
      ]}
    />
  );
  return [begin, alert];
}
