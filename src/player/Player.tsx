import { useCallback, useEffect, useRef, useState } from 'react';
import { evaluateWeight } from '../engine/progression';
import type { SessionLog } from '../engine/log';
import { formatKg } from '../engine/weights';
import { Alert, Button, OverlayRoot, Sheet } from '../components/ui';
import { endBeep, tickBeep, beep, unlockAudio } from '../lib/audio';
import { isAndroid } from '../lib/platform';
import { useWakeLock } from '../lib/useWakeLock';
import { useStore } from '../state/store';
import { Completion } from './Completion';
import {
  adjustRest, back, doneEarly, doneSet, endEarly, leadInRemainingMs, pause, restartExercise, resume, setOverride, setReps, settle,
  skipExercise, skipStep, startTimed, stepAt, timeLeftSec, timerRemainingMs, unitsOf, type PlayerState,
} from './machine';
import { AutoView, GetReadyView, RepsView, RestView, TimedWorkView, TopBar, WeightSheetBody, timedPhaseIndex, type Act } from './views';

/** Full-screen workout player. All timing is timestamp based; see machine.ts. */
export function Player({ state, setState, onClose }: { state: PlayerState; setState: (s: PlayerState | null) => void; onClose: () => void }) {
  const store = useStore();
  const { settings, ui, setUi, sessions, today } = store;
  const [now, setNow] = useState(() => Date.now());
  const [rootEl, setRootEl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    // Stop the page behind from scrolling / rubber-banding while the player covers it.
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  const ref = useRef(state);
  ref.current = state;
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [weightOpen, setWeightOpen] = useState(false);
  const [undo, setUndo] = useState<{ snapshot: PlayerState; name: string } | null>(null);
  const [saved, setSaved] = useState<{ toKg: number } | null>(null);
  const lastBeep = useRef('');
  const { unavailable } = useWakeLock(!state.finished);
  const [tipDismissed, setTipDismissed] = useState(false);

  const apply = useCallback((fn: (s: PlayerState, t: number) => PlayerState) => {
    const t = Date.now();
    const next = fn(ref.current, t);
    if (next !== ref.current) { ref.current = next; setState(next); }
    setNow(t);
  }, [setState]);

  // Ticker: settles elapsed timers (also after backgrounding) and plays end tones.
  useEffect(() => {
    unlockAudio();
    const tick = () => {
      const t = Date.now();
      const before = ref.current;
      const after = settle(before, t);
      if (after !== before) {
        if (settings.timerSounds && before.timer && !before.paused && t - (before.timer.startAt + before.timer.durMs) < 1500) endBeep();
        ref.current = after;
        setState(after);
      }
      setNow(t);
    };
    const id = setInterval(tick, 200);
    const vis = () => { if (document.visibilityState === 'visible') tick(); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', vis); };
  }, [setState, settings.timerSounds]);

  // 3-2-1 tones (and a midpoint tone between sides of a per-side hold).
  useEffect(() => {
    if (!settings.timerSounds || state.paused || state.finished || !state.timer) return;
    const lead = leadInRemainingMs(state, now);
    const secs = Math.ceil((lead > 0 ? lead : timerRemainingMs(state, now)) / 1000);
    const st = stepAt(state);
    const phase = st?.type === 'work' ? timedPhaseIndex(state, now) : 0;
    const key = `${state.idx}:${lead > 0 ? 'l' : 'c'}:${phase}:${secs}`;
    if (key === lastBeep.current) return;
    const prev = lastBeep.current.split(':');
    lastBeep.current = key;
    if (secs >= 1 && secs <= 3) {
      tickBeep();
      if (isAndroid()) navigator.vibrate?.(30);
    } else if (prev[0] === String(state.idx) && prev[2] !== String(phase) && lead === 0) beep(1000, 160);
  }, [now, state, settings.timerSounds]);

  const step = stepAt(state);
  const timeLeft = timeLeftSec(state, now);
  const paused = state.paused;
  const doPause = () => apply((s, t) => pause(s, t));

  const act: Act = {
    doneSet: () => apply((s, t) => doneSet(s, t)),
    startTimed: () => { unlockAudio(); apply((s, t) => startTimed(s, t)); },
    doneEarly: () => apply((s, t) => doneEarly(s, t)),
    skipStep: () => { unlockAudio(); apply((s, t) => skipStep(s, t)); },
    back: () => apply((s, t) => back(s, t)),
    skipExercise: () => {
      const snap = ref.current;
      const st = stepAt(snap);
      const name = st?.type === 'work' ? snap.session.exercises[st.ex].name : st?.type === 'timed' ? st.label : 'step';
      apply((s, t) => skipExercise(s, t));
      setUndo({ snapshot: snap, name });
    },
    adjustRest: (d) => apply((s, t) => adjustRest(s, d, t)),
    setReps: (i, r) => apply((s) => setReps(s, i, r)),
    openWeight: () => setWeightOpen(true),
  };

  useEffect(() => {
    if (!undo) return;
    const id = setTimeout(() => setUndo(null), 4000);
    return () => clearTimeout(id);
  }, [undo]);

  const toggleCues = () => setUi({ cuesOpen: !ui.cuesOpen });

  const finish = (log: SessionLog) => {
    store.saveSession(log);
    const d = evaluateWeight([...sessions, log], settings);
    if (d.action === 'increase') setSaved({ toKg: d.toKg });
    else onClose();
  };

  // End workout: with nothing logged, discard silently.
  const confirmEndNow = () => {
    setConfirmEnd(false);
    if (unitsOf(ref.current).done === 0) { setState(null); onClose(); return; }
    apply((s, t) => endEarly(s, t));
  };

  const body = (() => {
    if (state.finished) {
      return (
        <Completion
          s={state} setState={(n) => { ref.current = n; setState(n); }} sessions={sessions} daysPerWeek={settings.daysPerWeek} today={today} onSave={finish}
        />
      );
    }
    if (!step) return null;
    switch (step.type) {
      case 'getready': return <GetReadyView s={state} now={now} act={act} tip={unavailable && !ui.wakeTipShown && !tipDismissed ? (
        <div className="mt-3 flex items-center gap-2 rounded-full bg-fill-3 py-1.5 pl-4 pr-1 text-left text-footnote text-label-2" role="note">
          <span className="flex-1">Screen might lock mid-set. Tip: Settings {'\u203a'} Display {'\u203a'} Auto-Lock.</span>
          <button type="button" aria-label="Dismiss" className="grid size-8 place-items-center rounded-full active:bg-fill" onClick={() => { setTipDismissed(true); setUi({ wakeTipShown: true }); }}>{'\u2715'}</button>
        </div>
      ) : null} />;
      case 'rest': return <RestView s={state} now={now} act={act} />;
      case 'timed': return <AutoView s={state} now={now} act={act} cuesOpen={ui.cuesOpen} toggleCues={toggleCues} />;
      case 'work':
        return state.session.exercises[step.ex].type === 'time'
          ? <TimedWorkView s={state} now={now} act={act} cuesOpen={ui.cuesOpen} toggleCues={toggleCues} onPause={doPause} />
          : <RepsView s={state} act={act} cuesOpen={ui.cuesOpen} toggleCues={toggleCues} />;
    }
  })();

  return (
    <div ref={setRootEl} className="theme-shadow anim-sheet fixed inset-0 z-50 flex flex-col overscroll-none bg-canvas text-label" data-testid="player">
      <OverlayRoot.Provider value={rootEl}>
      <div data-testid="player-content" className="mx-auto flex min-h-0 w-full max-w-[480px] flex-1 flex-col pl-safe-l pr-safe-r" aria-hidden={(paused && !state.finished) || undefined} {...(paused && !state.finished ? { inert: true } : {})}>
        {!state.finished && <TopBar s={state} timeLeft={timeLeft} onPause={doPause} />}
        <div key={state.idx} className="anim-step flex min-h-0 flex-1 flex-col">{body}</div>
        {undo && !state.finished && (
          <div role="status" className="pointer-events-auto absolute inset-x-4 bottom-[calc(max(env(safe-area-inset-bottom),16px)+88px)] mx-auto flex max-w-[448px] items-center justify-between rounded-full bg-label px-4 py-2.5 text-subhead text-canvas shadow-float">
            <span>Skipped {undo.name}</span>
            <button type="button" className="min-h-[32px] px-2 font-semibold text-accent" onClick={() => { const snap = undo.snapshot; setUndo(null); const restored = restartExercise(snap, Date.now()); ref.current = restored; setState(restored); }}>Undo</button>
          </div>
        )}
      </div>

      {paused && !state.finished && (
        <div data-testid="paused-overlay" className="absolute inset-0 z-[60] flex flex-col bg-canvas" role="dialog" aria-modal="true" aria-label="Paused">
          <div className="mx-auto flex min-h-0 w-full max-w-[480px] flex-1 flex-col justify-end px-4 pb-[max(env(safe-area-inset-bottom),16px)]">
            <div className="mb-auto mt-[30vh] text-center text-label">
              <h2 className="text-title-1" data-autofocus tabIndex={-1}>Paused</h2>
              <p className="mt-1 text-subhead text-label-2">{unitsOf(state).done} of {unitsOf(state).total} {unitsOf(state).label} {'·'} {Math.ceil(timeLeft / 60)} min left</p>
            </div>
            <Button variant="player" onClick={() => apply((s, t) => resume(s, t))}>Resume</Button>
            <div className="mt-3 overflow-hidden rounded-btn bg-surface-2">
              <button type="button" className="h-[50px] w-full border-b border-separator text-headline active:bg-fill-2" onClick={() => apply((s, t) => resume(restartExercise(s, t), t))}>Restart exercise</button>
              <button type="button" className="h-[50px] w-full text-headline text-danger active:bg-fill-2" onClick={() => setConfirmEnd(true)}>End workout</button>
            </div>
          </div>
        </div>
      )}

      <Alert
        open={confirmEnd} title="End workout?" message="We'll save what you've done so far." onClose={() => setConfirmEnd(false)}
        buttons={[{ label: 'Keep going', style: 'bold', onPress: () => setConfirmEnd(false) }, { label: 'End', style: 'destructive', onPress: confirmEndNow }]}
      />

      <Sheet open={weightOpen} onClose={() => setWeightOpen(false)} title="Today's weight" z="z-[70]" action={<button type="button" className="min-h-tap px-2 text-body font-semibold text-accent" onClick={() => setWeightOpen(false)}>Done</button>}>
        <WeightSheetBody
          base={state.session.weightCtx.baseKg} today={state.overrideKg ?? state.session.weightCtx.baseKg} increment={settings.incrementKg}
          onChange={(kg) => apply((s) => setOverride(s, kg === s.session.weightCtx.baseKg ? null : kg))}
        />
      </Sheet>

      <Sheet open={!!saved} onClose={() => { setSaved(null); onClose(); }} title="Ready to move up" z="z-[70]">
        <p className="pb-4 text-body">Nice. You{'’'}re ready for {saved ? formatKg(saved.toKg) : ''} kg next session.</p>
        <Button variant="tinted" className="w-full" onClick={() => { if (saved) { store.updateSettings({ currentWeightKg: saved.toKg }); store.toast(`Now training with ${formatKg(saved.toKg)} kg.`); } setSaved(null); onClose(); }}>
          Move up to {saved ? formatKg(saved.toKg) : ''} kg
        </Button>
        <Button variant="plain" className="mx-auto mt-1 flex" onClick={() => { store.setUi({ progressionDismissedAt: sessions.length + 1 }); setSaved(null); onClose(); }}>Not yet</Button>
      </Sheet>
      </OverlayRoot.Provider>
    </div>
  );
}
