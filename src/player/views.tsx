import { useState, type ReactNode } from 'react';
import { formatClock } from '../engine/dates';
import { exerciseById } from '../engine/program';
import type { PlannedExercise, Step } from '../engine/session';
import { formatKg } from '../engine/weights';
import { Icon } from '../components/icons';
import { Button, cx, IconButton, Ring, Stepper } from '../components/ui';
import { prescription, repsLabel } from '../lib/format';
import { IllustrationHero } from '../components/Illustration';
import {
  exerciseFor, leadInRemainingMs, phasesOf, previousWorkIdx, stepAt, timerRemainingMs, weightFor, type PlayerState,
} from './machine';

export type Act = {
  doneSet: () => void; startTimed: () => void; doneEarly: () => void; skipStep: () => void; back: () => void; skipExercise: () => void;
  adjustRest: (d: number) => void; setReps: (stepIdx: number, reps: number) => void; openWeight: () => void;
};

const ringSize = (vw: number, cap: number) => `min(${vw}vw, ${cap}px)`;

function Cues({ cues, open, onToggle, safety, exercise }: { cues: string[]; open: boolean; onToggle: () => void; safety?: string; exercise?: { id: string; name: string } }) {
  return (
    <div className="mt-4 flex min-h-0 flex-1 flex-col">
      {/* The picture is the priority: always visible, filling the space left above the controls (never cropped),
          above the collapsible text cues. If there is little room it keeps a usable minimum and the area scrolls. */}
      {exercise && <IllustrationHero exerciseId={exercise.id} name={exercise.name} className="mb-4" />}
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-tap w-full items-center justify-between rounded-btn bg-surface-2 px-4 text-left text-headline">
        Form cues
        <Icon name="chevron-down" size={18} className={cx('text-label-2 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <ul className="mt-3 space-y-1.5 px-1 text-body text-label" style={{ lineHeight: 1.5 }}>
          {cues.map((c) => <li key={c} className="ml-4 list-disc">{c}</li>)}
          {safety && <li className="ml-4 list-none text-subhead text-label-2">{safety}</li>}
        </ul>
      )}
    </div>
  );
}

/** Where the exercise is in the tri-set: index of the exercise and round. */
export function setProgress(s: PlayerState, stepIdx = s.idx) {
  const st = stepAt(s, stepIdx);
  if (!st || st.type !== 'work') return null;
  return { exIdx: st.ex, round: st.round, exCount: s.session.exercises.length, rounds: s.session.rounds };
}

function nextWorkAfter(s: PlayerState, from = s.idx): { ex: PlannedExercise; round: number } | null {
  for (let i = from + 1; i < s.session.steps.length; i++) {
    const st = s.session.steps[i];
    if (st.type === 'work' && !s.skippedEx.includes(st.ex)) return { ex: s.session.exercises[st.ex], round: st.round };
  }
  return null;
}
function nextLabel(s: PlayerState): string {
  const n = nextWorkAfter(s);
  if (n) return `Up next: ${n.ex.name} · ${n.ex.rounds} × ${repsLabel(n.ex)}`;
  const after = s.session.steps.slice(s.idx + 1).find((x): x is Extract<Step, { type: 'timed' }> => x.type === 'timed');
  return after ? `Up next: ${after.label}` : 'Last one. Finish strong.';
}

export function SetDots({ total, done }: { total: number; done: number }) {
  return (
    <span className="ml-2 inline-flex items-center gap-1.5" aria-hidden>
      {Array.from({ length: total }, (_, i) => <span key={i} className={cx('size-2.5 rounded-full', i < done ? 'bg-accent' : 'bg-fill')} />)}
    </span>
  );
}

function Title({ name }: { name: string }) {
  return <h1 className={cx('mt-1 font-bold leading-tight text-label', name.length > 26 ? 'text-title-1' : 'text-[2rem]')}>{name}</h1>;
}

export function rirText(ex: PlannedExercise): string {
  return ex.rir === 0 ? 'On your last set, go until form starts to slip.' : `Stop when you could do about ${ex.rir} more good rep${ex.rir === 1 ? '' : 's'}.`;
}

export function Controls({ s, act, primary, hideSides }: { s: PlayerState; act: Act; primary: ReactNode; hideSides?: boolean }) {
  const canBack = previousWorkIdx(s) !== null;
  return (
    <div className="flex items-center gap-3 px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-3">
      {!hideSides && <IconButton size={56} icon="backward" solid label="Previous set" disabled={!canBack} onClick={act.back} />}
      <div className="min-w-0 flex-1">{primary}</div>
      {!hideSides && <IconButton size={56} icon="forward" solid label="Skip exercise" onClick={act.skipExercise} />}
    </div>
  );
}

// ---------------- Get ready ----------------
export function GetReadyView({ s, now, act, tip }: { s: PlayerState; now: number; act: Act; tip?: ReactNode }) {
  const secs = Math.max(1, Math.ceil(timerRemainingMs(s, now) / 1000));
  const first = s.session.steps[1];
  const firstName = first?.type === 'timed' ? first.label : first?.type === 'work' ? s.session.exercises[first.ex].name : '';
  const firstWork = s.session.exercises[0];
  const kg = s.session.weightKg !== null ? (s.overrideKg ?? s.session.weightKg) : null;
  return (
    <>
      <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
        <p className="text-title-3 text-label-2">Get ready</p>
        <Ring progress={timerRemainingMs(s, now) / 5000} size={ringSize(56, 220)} className="mt-4">
          <span role="timer" className="tnum text-display-xl leading-none">{secs}</span>
        </Ring>
        <p className="mt-6 text-title-2">First up: {firstName}</p>
        {kg !== null && firstWork && <p className="mt-1 text-body text-label-2">Grab your {formatKg(kg)} kg dumbbells</p>}
        {tip}
      </div>
      <div className="px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-3">
        <Button variant="player" onClick={act.skipStep}>Start now</Button>
      </div>
    </>
  );
}

// ---------------- Reps exercise ----------------
export function RepsView({ s, act, cuesOpen, toggleCues }: { s: PlayerState; act: Act; cuesOpen: boolean; toggleCues: () => void }) {
  const ex = exerciseFor(s)!;
  const p = setProgress(s)!;
  const kg = weightFor(s, ex);
  const doneSets = p.round;
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-2">
        {s.restsUp && <span className="mb-2 inline-flex h-7 items-center rounded-full bg-accent-soft px-2.5 text-footnote font-medium text-accent">Rest{'’'}s up</span>}
        <p className="text-footnote font-semibold uppercase text-label-2">Exercise {p.exIdx + 1} of {p.exCount}</p>
        <Title name={ex.name} />
        <p className="mt-2 flex items-center text-title-3 text-accent">Set {p.round + 1} of {p.rounds}<SetDots total={p.rounds} done={doneSets} /></p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-card bg-surface-2 py-[min(1rem,1.5dvh)] text-center">
            <div className="tnum text-display-l" style={{ fontSize: 'min(16vw, 4rem, 8dvh)' }}>{repsLabel(ex)}</div>
            <div className="text-footnote text-label-2">{ex.perSide ? 'reps each side' : 'reps'}</div>
          </div>
          {ex.usesWeight && kg !== null ? (
            <button type="button" onClick={act.openWeight} aria-label={`Today's weight, ${formatKg(kg)} kilograms. Tap to change.`} className="relative rounded-card bg-surface-2 py-[min(1rem,1.5dvh)] text-center active:brightness-90">
              <div className="tnum text-display-l" style={{ fontSize: 'min(16vw, 4rem, 8dvh)' }}>{formatKg(kg)}</div>
              <div className="text-footnote text-label-2">{ex.loadMode === 'single' ? 'kg, one dumbbell' : 'kg each'}</div>
              <Icon name="chevron-down" size={14} className="absolute right-2.5 top-2.5 text-label-3" />
            </button>
          ) : (
            <div className="grid place-items-center rounded-card bg-surface-2 py-[min(1rem,1.5dvh)] text-center">
              <div className="text-title-3">Bodyweight</div>
              <div className="text-footnote text-label-2">no dumbbells</div>
            </div>
          )}
        </div>
        <p className="mt-3 text-footnote text-label-2">{rirText(ex)}</p>
        <Cues cues={ex.cues} safety={ex.safety} open={cuesOpen} onToggle={toggleCues} exercise={{ id: ex.exerciseId, name: ex.name }} />
      </div>
      <p className="px-4 pt-2 text-center text-subhead text-label-2">{nextLabel(s)}</p>
      <Controls s={s} act={act} primary={<Button variant="player" onClick={act.doneSet}>Done set</Button>} />
    </>
  );
}

// ---------------- Timed main exercise ----------------
function phaseInfo(ex: PlannedExercise, elapsedSec: number) {
  const phases = phasesOf(ex);
  let acc = 0;
  for (let i = 0; i < phases.length; i++) {
    if (elapsedSec < acc + phases[i].sec || i === phases.length - 1) {
      return { index: i, count: phases.length, label: phases[i].label, remaining: Math.max(0, acc + phases[i].sec - elapsedSec), total: phases[i].sec };
    }
    acc += phases[i].sec;
  }
  return { index: 0, count: 1, label: 'Hold', remaining: 0, total: 1 };
}
export function timedPhaseIndex(s: PlayerState, now: number): number {
  const ex = exerciseFor(s);
  if (!ex || !s.timer) return 0;
  const total = phasesOf(ex).reduce((a, p) => a + p.sec, 0);
  return phaseInfo(ex, total - timerRemainingMs(s, now) / 1000).index;
}

export function TimedWorkView({ s, now, act, cuesOpen, toggleCues, onPause }: { s: PlayerState; now: number; act: Act; cuesOpen: boolean; toggleCues: () => void; onPause: () => void }) {
  const ex = exerciseFor(s)!;
  const p = setProgress(s)!;
  const total = phasesOf(ex).reduce((a, x) => a + x.sec, 0);
  const lead = leadInRemainingMs(s, now);
  const started = s.timer !== null;
  const counting = started && lead === 0;
  const elapsed = counting ? total - timerRemainingMs(s, now) / 1000 : 0;
  const info = phaseInfo(ex, elapsed);
  const secsLeft = Math.ceil(info.remaining - (counting ? 0 : 0));
  const lastThree = counting && secsLeft <= 3 && secsLeft > 0;
  const progress = !started ? 1 : lead > 0 ? 1 : info.remaining / info.total;
  const digits = !started ? formatClock(info.total) : lead > 0 ? String(Math.ceil(lead / 1000)) : formatClock(info.remaining);
  const label = !started ? (ex.perSide ? 'Each side' : 'Hold') : lead > 0 ? 'Get set' : ex.perSide ? `${info.label} of ${info.count}` : info.label;
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-2">
        <p className="text-footnote font-semibold uppercase text-label-2">Exercise {p.exIdx + 1} of {p.exCount}</p>
        <Title name={ex.name} />
        <p className="mt-2 flex items-center text-title-3 text-accent">Set {p.round + 1} of {p.rounds}<SetDots total={p.rounds} done={p.round} /></p>
        <div className="mt-5 flex justify-center">
          <Ring progress={progress} size={ringSize(64, 260)}>
            <div className="text-center">
              <div role="timer" aria-live="off" className={cx('tnum font-semibold leading-none', lastThree ? 'text-accent' : 'text-label')} style={{ fontSize: 'min(20vw, 5rem)' }}>{digits}</div>
              <div className="mt-1 text-title-3 text-label-2">{label}</div>
            </div>
          </Ring>
        </div>
        {counting && <div className="mt-2 flex justify-center"><Button variant="plain" onClick={act.doneEarly}>Done early</Button></div>}
        <Cues cues={ex.cues} safety={ex.safety} open={cuesOpen} onToggle={toggleCues} exercise={{ id: ex.exerciseId, name: ex.name }} />
      </div>
      <p className="px-4 pt-2 text-center text-subhead text-label-2">{nextLabel(s)}</p>
      <Controls
        s={s} act={act}
        primary={
          !started ? <Button variant="player" onClick={act.startTimed}>Start {info.total} s{ex.perSide ? ' each side' : ''}</Button>
            : <Button variant="player" onClick={onPause}>Pause</Button>
        }
      />
    </>
  );
}

// ---------------- Auto-running steps: warm-up, cool-down, bike, mobility ----------------
export function AutoView({ s, now, act, cuesOpen, toggleCues }: { s: PlayerState; now: number; act: Act; cuesOpen: boolean; toggleCues: () => void }) {
  const st = stepAt(s) as Extract<Step, { type: 'timed' }>;
  const ex = exerciseById[st.exerciseId];
  const rem = timerRemainingMs(s, now) / 1000;
  const lastThree = rem <= 3 && rem > 0;
  const roleLabel = st.role === 'warmup' ? 'Warm-up' : st.role === 'cooldown' ? 'Cool-down' : st.role === 'bike' ? (ex.equipment.includes('bike') ? 'Bike' : 'Cardio') : 'Mobility';
  const idxInRole = s.session.steps.filter((x) => x.type === 'timed');
  const n = idxInRole.indexOf(st) + 1;
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-2">
        {s.restsUp && <span className="mb-2 inline-flex h-7 items-center rounded-full bg-accent-soft px-2.5 text-footnote font-medium text-accent">Rest{'’'}s up</span>}
        <p className="text-footnote font-semibold uppercase text-label-2">{roleLabel} {'·'} {n} of {idxInRole.length}</p>
        <Title name={st.label} />
        {st.label !== ex.name && <p className="mt-1 text-body text-label-2">{ex.name}</p>}
        {st.note && <p className="mt-1 text-subhead text-label-2">{st.note}</p>}
        <div className="mt-5 flex justify-center">
          <Ring progress={rem / st.sec} size={ringSize(64, 260)} accent={st.work || st.role !== 'bike'}>
            <div role="timer" aria-live="off" className={cx('tnum font-semibold leading-none', lastThree ? 'text-accent' : 'text-label')} style={{ fontSize: 'min(20vw, 5rem)' }}>{formatClock(rem)}</div>
          </Ring>
        </div>
        <Cues cues={ex.cues} safety={ex.safety} open={cuesOpen} onToggle={toggleCues} exercise={{ id: st.exerciseId, name: ex.name }} />
      </div>
      <Controls s={s} act={act} hideSides primary={<Button variant="grey" className="!h-[72px] !rounded-player !text-title-3 w-full" onClick={act.skipStep}>Skip</Button>} />
    </>
  );
}

// ---------------- Rest ----------------
export function RestView({ s, now, act }: { s: PlayerState; now: number; act: Act }) {
  const st = stepAt(s) as Extract<Step, { type: 'rest' }>;
  const rem = timerRemainingMs(s, now) / 1000;
  const lastThree = rem <= 3 && rem > 0;
  const prevIdx = s.idx - 1;
  const prevStep = stepAt(s, prevIdx);
  const entry = s.entries[prevIdx];
  const prevEx = prevStep?.type === 'work' ? s.session.exercises[prevStep.ex] : null;
  const nextEx = s.session.exercises[st.next];
  const nextRound = prevStep?.type === 'work' ? (st.kind === 'round' ? prevStep.round + 1 : prevStep.round) : 0;
  const nextKg = nextEx ? weightFor(s, nextEx) : null;
  const durMs = s.timer?.durMs ?? st.sec * 1000;
  const step = st.sec <= 20 ? 5 : 15;
  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-2 text-center">
        <p className="mt-1 text-title-3 text-label-2">Rest</p>
        {prevEx && entry && !entry.skipped && (
          <div className="mt-2 rounded-card bg-surface-2 p-3 text-left">
            {entry.reps !== undefined ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-callout text-label-2">Reps you did</span>
                <div className="flex items-center gap-2">
                  <IconButton size={56} icon="minus" label="Fewer reps" onClick={() => act.setReps(prevIdx, (entry.reps ?? 0) - 1)} />
                  <span className="tnum w-12 text-center text-title-1" aria-live="polite">{entry.reps}</span>
                  <IconButton size={56} icon="plus" label="More reps" disabled={(entry.reps ?? 0) >= prevEx.repMax + 5} onClick={() => act.setReps(prevIdx, (entry.reps ?? 0) + 1)} />
                </div>
              </div>
            ) : (
              <p className="text-callout text-label-2">Held <span className="tnum font-semibold text-label">{formatClock(entry.seconds ?? 0)}</span></p>
            )}
          </div>
        )}
        <div className="mt-3 flex justify-center">
          <Ring progress={durMs ? (rem * 1000) / durMs : 0} size="min(56vw, 220px, 24dvh)">
            <div role="timer" aria-live="off" className={cx('tnum font-semibold leading-none', lastThree ? 'text-accent' : 'text-label')} style={{ fontSize: 'min(18vw, 4.5rem, 8dvh)' }}>{formatClock(rem)}</div>
          </Ring>
        </div>
        <div className="mt-3 flex justify-center gap-3">
          <Button variant="grey" className="!h-11 !text-callout" disabled={rem <= step} onClick={() => act.adjustRest(-step)} aria-label={`Shorten rest by ${step} seconds`}>{'\u2212'} {step} s</Button>
          <Button variant="grey" className="!h-11 !text-callout" onClick={() => act.adjustRest(step)} aria-label={`Add ${step} seconds of rest`}>+ {step} s</Button>
        </div>
        {nextEx && <p className="sr-only-text">{prescription(nextEx, nextKg)}</p>}
      </div>
      {nextEx && (
        <p className="px-4 pt-2 text-center text-subhead text-label-2">
          Next: {nextEx.name} {'\u00b7'} Set {nextRound + 1} of {s.session.rounds}{nextKg !== null && nextEx.usesWeight ? ` \u00b7 ${formatKg(nextKg)} kg` : ''}
        </p>
      )}
      <Controls s={s} act={act} primary={<Button variant="player" onClick={act.skipStep}>Skip rest</Button>} />
    </>
  );
}

// ---------------- Top bar ----------------
export function TopBar({ s, timeLeft, onPause }: { s: PlayerState; timeLeft: number; onPause: () => void }) {
  const sess = s.session;
  const segs: number[] = [];
  if (sess.kind === 'strength') {
    sess.exercises.forEach((_, exIdx) => {
      let done = 0;
      sess.steps.forEach((st, i) => { if (st.type === 'work' && st.ex === exIdx && s.entries[i]) done++; });
      segs.push(Math.min(1, done / sess.rounds));
    });
  } else {
    sess.steps.forEach((st, i) => { if (st.type === 'timed') segs.push(s.finished || i < s.idx ? 1 : i === s.idx ? 0.5 : 0); });
  }
  return (
    <header className="flex items-center gap-3 px-4 pt-[env(safe-area-inset-top)]" style={{ minHeight: 'calc(52px + env(safe-area-inset-top))' }}>
      <IconButton icon="pause" solid label="Pause workout" onClick={onPause} />
      <div className="flex min-w-0 flex-1 gap-1" role="progressbar" aria-label="Workout progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((segs.reduce((a, b) => a + b, 0) / Math.max(1, segs.length)) * 100)}>
        {segs.map((f, i) => (
          <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-fill-3"><span className="block h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${f * 100}%` }} /></span>
        ))}
      </div>
      <span className="tnum text-subhead text-label-2" aria-label="Time left">{formatClock(timeLeft)}</span>
    </header>
  );
}

export function WeightSheetBody({ base, today, increment, onChange }: { base: number; today: number; increment: number; onChange: (kg: number) => void }) {
  const [v, setV] = useState(today);
  const set = (n: number) => { const x = Math.round(n * 1000) / 1000; setV(x); onChange(x); };
  return (
    <div className="pb-2">
      <div className="flex items-center justify-between rounded-group bg-surface-2 px-4 py-2">
        <span className="text-body">Today{'’'}s weight</span>
        <Stepper label="Today's weight" display={`${formatKg(v)} kg`} decDisabled={v - increment < increment} incDisabled={v + increment > base} onDec={() => set(v - increment)} onInc={() => set(v + increment)} />
      </div>
      <p className="px-1 pt-2 text-footnote text-label-2">
        {v !== base ? `Just for today. Your current weight stays ${formatKg(base)} kg, and this session won’t count toward moving up.` : 'Change this if you only have lighter dumbbells handy. It applies to today only.'}
      </p>
    </div>
  );
}
