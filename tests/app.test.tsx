import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { ACTIVE_KEY, STORAGE_KEY, buildBackup, defaultData, type AppData } from '../src/state/storage';
import { exLog, log, rated, topAnchor } from './helpers';

// Sunday 29 Nov 2026, 9am local. Only Date is faked so timers and user-event still run in real time.
const NOW = new Date('2026-11-29T09:00:00');
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

const stored = (): AppData => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
const isoDaysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const seed = (over: Partial<AppData> = {}) => localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...defaultData(), ...over }));
const user = () => userEvent.setup();
const tab = (name: string) => screen.getByRole('tab', { name });

/** Tap through a whole workout (works for any session made of reps sets / skippable steps). */
async function completeWorkout(u: ReturnType<typeof userEvent.setup>) {
  await u.click(screen.getByRole('button', { name: 'Start' }));
  await u.click(await screen.findByRole('button', { name: 'Start now' }));
  for (let i = 0; i < 80; i++) {
    if (screen.queryByText('How did that feel?')) return;
    const doneSet = screen.queryByRole('button', { name: 'Done set' });
    const skipRest = screen.queryByRole('button', { name: 'Skip rest' });
    const skip = screen.queryByRole('button', { name: 'Skip' });
    const timed = screen.queryByRole('button', { name: /^Start \d+ s/ });
    if (doneSet) await u.click(doneSet);
    else if (skipRest) await u.click(skipRest);
    else if (timed) { await u.click(timed); vi.setSystemTime(new Date(Date.now() + 4000)); await u.click(await screen.findByRole('button', { name: 'Done early' }, { timeout: 5000 })); } // Date is frozen in these tests: skip the 3 s lead-in
    else if (skip) await u.click(skip);
    else await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  }
  throw new Error('workout did not finish');
}

describe('first run', () => {
  it('shows Today with defaults applied immediately and a one-tap Start', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Today', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('SUNDAY 29 NOVEMBER')).toBeInTheDocument();
    expect(screen.getByText('You’re all set')).toBeInTheDocument(); // compact welcome (two overlay cards)
    expect(screen.getByRole('heading', { name: 'Press & Row' })).toBeInTheDocument();
    expect(screen.getByText('10 min · 3 exercises')).toBeInTheDocument();
    expect(screen.getByText('10 kg dumbbells')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(screen.getByText('Safety first')).toBeInTheDocument(); // safety card, shown once
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull(); // nothing written until the user changes something
  });
  it('welcome card can be dismissed and stays dismissed', async () => {
    const u = user();
    const { unmount } = render(<App />);
    await u.click(screen.getAllByRole('button', { name: 'Dismiss' })[0]);
    expect(screen.queryByText('You’re all set')).not.toBeInTheDocument();
    unmount();
    render(<App />);
    expect(screen.queryByText('You’re all set')).not.toBeInTheDocument();
  });
});

describe('tabs', () => {
  it('renders every tab', async () => {
    const u = user();
    render(<App />);
    await u.click(tab('Program'));
    expect(screen.getByRole('heading', { name: 'Program', level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/Foundation · Week 1 of 4/)).toBeInTheDocument();
    expect(screen.getByText('How weights go up')).toBeInTheDocument();
    await u.click(tab('Progress'));
    expect(screen.getByRole('heading', { name: 'Progress', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Your progress lives here')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Dumbbell weight: you 10 kg, recommended 10 kg this week; 12.5 kg expected around week 3/ })).toBeInTheDocument();
    expect(screen.getByText('Your line starts after your first session.')).toBeInTheDocument();
    await u.click(tab('Settings'));
    expect(screen.getByRole('heading', { name: 'Settings', level: 1 })).toBeInTheDocument();
    await u.click(tab('Today'));
    expect(screen.getByRole('heading', { name: 'Today', level: 1 })).toBeInTheDocument();
  });
  it('Program lists the week and opens a day sheet with exercises', async () => {
    const u = user();
    render(<App />);
    await u.click(tab('Program'));
    const row = screen.getByRole('button', { name: /Sunday, .*today/ });
    await u.click(row);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: /Dumbbell Floor Press/ })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });
});

describe('settings', () => {
  it('start with the documented defaults', async () => {
    const u = user();
    render(<App />);
    await u.click(tab('Settings'));
    expect(screen.getByRole('radio', { name: '10 min' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '7' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Timer sounds' })).toBeChecked();
    for (const g of ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core']) expect(screen.getByRole('switch', { name: g })).toBeChecked();
    expect(screen.getByRole('group', { name: 'Starting weight, 10 kg' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Current weight, 10 kg' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '2.5 kg' })).toBeChecked();
    expect(screen.getByRole('group', { name: 'Max weight, 24 kg' })).toBeInTheDocument();
    expect(screen.getByText(/Last backup: never/)).toBeInTheDocument();
    expect(screen.getByText(/isn't medical advice/)).toBeInTheDocument();
  });

  it('changes save instantly, persist across a relaunch and update Today', async () => {
    const u = user();
    const first = render(<App />);
    await u.click(tab('Settings'));
    await u.click(screen.getByRole('radio', { name: '5 min' }));
    await u.click(screen.getByRole('radio', { name: '4' }));
    await u.click(screen.getByRole('switch', { name: 'Timer sounds' }));
    await u.click(screen.getByRole('switch', { name: 'Chest' }));
    await u.click(screen.getByRole('button', { name: 'Increase current weight' }));
    await u.click(screen.getByRole('radio', { name: '5 kg' }));
    await u.click(screen.getByRole('button', { name: 'Decrease max weight' }));
    expect(stored().settings).toMatchObject({
      sessionLengthMin: 5, daysPerWeek: 4, timerSounds: false, focusAreas: ['back', 'shoulders', 'arms', 'legs', 'core'], currentWeightKg: 12.5, incrementKg: 5, maxWeightKg: 19,
    });
    first.unmount();

    render(<App />); // relaunch
    // Sunday isn't a training day on a 4-day plan, and the optional session follows the 5-min length
    expect(screen.getByRole('heading', { name: 'Rest day' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Optional/ })).not.toBeInTheDocument();
    await u.click(tab('Settings'));
    expect(screen.getByRole('radio', { name: '5 min' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '4' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Timer sounds' })).not.toBeChecked();
    expect(screen.getByRole('switch', { name: 'Chest' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: '5 kg' })).toBeChecked();
  });

  it('starting weight drags current weight along when there is no history', async () => {
    const u = user();
    render(<App />);
    await u.click(tab('Settings'));
    await u.click(screen.getByRole('button', { name: 'Increase starting weight' }));
    expect(screen.getByRole('group', { name: 'Starting weight, 12.5 kg' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Current weight, 12.5 kg' })).toBeInTheDocument();
  });

  it('the last remaining focus area cannot be turned off', async () => {
    const u = user();
    render(<App />);
    await u.click(tab('Settings'));
    for (const g of ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs']) await u.click(screen.getByRole('switch', { name: g }));
    expect(screen.getByRole('switch', { name: 'Core' })).toBeDisabled();
    expect(screen.getByRole('switch', { name: 'Core' })).toBeChecked();
    expect(screen.getByText('Keep at least one area on.')).toBeInTheDocument();
    expect(stored().settings.focusAreas).toEqual(['core']);
  });

  it('steppers step by the increment and respect limits', async () => {
    const u = user();
    seed({ settings: { ...defaultData().settings, startWeightKg: 1, currentWeightKg: 1, incrementKg: 1 } });
    render(<App />);
    await u.click(tab('Settings'));
    expect(screen.getByRole('button', { name: 'Decrease current weight' })).toBeDisabled();
    await u.click(screen.getByRole('button', { name: 'Increase current weight' }));
    expect(screen.getByRole('group', { name: 'Current weight, 2 kg' })).toBeInTheDocument();
  });

  it('shows About & safety', async () => {
    const u = user();
    render(<App />);
    await u.click(tab('Settings'));
    await u.click(screen.getByRole('button', { name: /About & safety/ }));
    const d = await screen.findByRole('dialog');
    expect(within(d).getByText(/See a doctor before starting/)).toBeInTheDocument();
    expect(within(d).getByText(/Never hold your breath/)).toBeInTheDocument();
  });
});

describe('workout flow', () => {
  it('a workout can be completed and logged', async () => {
    const u = user();
    render(<App />);
    await completeWorkout(u);
    expect(screen.getByText('Session done')).toBeInTheDocument();
    await u.click(screen.getByRole('radio', { name: 'Just right' }));
    await u.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Done for today')).toBeInTheDocument();
    const d = stored();
    expect(d.sessions).toHaveLength(1);
    expect(d.sessions[0]).toMatchObject({ templateId: 'upper_a', completed: true, rating: 'just_right', unitsDone: 9, unitsTotal: 9, weightKg: 10, date: '2026-11-29' });
    expect(d.sessions[0].exercises).toHaveLength(3);
    expect(d.sessions[0].exercises[0].sets).toEqual([{ reps: 8 }, { reps: 8 }, { reps: 8 }]);
    expect(localStorage.getItem(ACTIVE_KEY)).toBeNull();
    // tomorrow shows next, welcome is gone, progress reflects it
    expect(screen.queryByText('Welcome to Cadence')).not.toBeInTheDocument();
    expect(screen.getByText('Tomorrow')).toBeInTheDocument();
    await u.click(tab('Progress'));
    expect(screen.queryByText('Your progress lives here')).not.toBeInTheDocument();
    expect(screen.getByText('day streak')).toBeInTheDocument();
    expect(screen.getByText('1 of 7 sessions')).toBeInTheDocument();
  });

  it('logs the reps edited during rest', async () => {
    const u = user();
    render(<App />);
    await u.click(screen.getByRole('button', { name: 'Start' }));
    await u.click(await screen.findByRole('button', { name: 'Start now' }));
    while (!screen.queryByRole('button', { name: 'Done set' })) await u.click(await screen.findByRole('button', { name: 'Skip' }));
    expect(screen.getByText('Exercise 1 of 3')).toBeInTheDocument();
    expect(screen.getByText('Set 1 of 3')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Done set' }));
    expect(await screen.findByText('8', { selector: '[aria-live="polite"]' })).toBeInTheDocument(); // default: bottom of range
    await u.click(screen.getByRole('button', { name: 'More reps' }));
    await u.click(screen.getByRole('button', { name: 'More reps' }));
    expect(screen.getByText('Reps you did')).toBeInTheDocument();
    expect(screen.getByText(/Next: Dumbbell Bent-over Row · Set 1 of 3 · 10 kg/)).toBeInTheDocument();
    // abandon via End workout with one set logged -> completion in "ended early" mode
    await u.click(screen.getByRole('button', { name: 'Pause workout' }));
    await u.click(screen.getByRole('button', { name: 'End workout' }));
    await u.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'End' }));
    expect(await screen.findByText('Session logged')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Skip feedback' }));
    expect(await screen.findByText('Session logged')).toBeInTheDocument(); // Today hero, partial
    expect(stored().sessions[0]).toMatchObject({ completed: false, unitsDone: 1, rating: null });
    expect(stored().sessions[0].exercises[0].sets).toEqual([{ reps: 10 }]);
  });

  it('ending a workout with nothing logged discards it', async () => {
    const u = user();
    render(<App />);
    await u.click(screen.getByRole('button', { name: 'Start' }));
    await u.click(await screen.findByRole('button', { name: 'Pause workout' }));
    expect(screen.getByText('Paused')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'End workout' }));
    expect(screen.getByText('End workout?')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'End' }));
    expect(await screen.findByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(stored()?.sessions ?? []).toHaveLength(0);
    expect(localStorage.getItem(ACTIVE_KEY)).toBeNull();
  });

  it('can be resumed after the app is killed mid-session (same day)', async () => {
    const u = user();
    const first = render(<App />);
    await u.click(screen.getByRole('button', { name: 'Start' }));
    await u.click(await screen.findByRole('button', { name: 'Start now' }));
    await screen.findByRole('button', { name: 'Skip' });
    first.unmount();
    render(<App />);
    expect(screen.getByText('In progress')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Resume' }));
    expect(await screen.findByRole('button', { name: 'Pause workout' })).toBeInTheDocument();
  });

  it('turns an interrupted session from an earlier day into a partial log', async () => {
    const u = user();
    const first = render(<App />);
    await u.click(screen.getByRole('button', { name: 'Start' }));
    await u.click(await screen.findByRole('button', { name: 'Start now' }));
    while (!screen.queryByRole('button', { name: 'Done set' })) await u.click(await screen.findByRole('button', { name: 'Skip' }));
    for (let i = 0; i < 5; i++) {
      await u.click(screen.getByRole('button', { name: 'Done set' }));
      await u.click(await screen.findByRole('button', { name: 'Skip rest' }));
    }
    first.unmount();
    vi.setSystemTime(new Date('2026-11-30T09:00:00'));
    render(<App />);
    await waitFor(() => expect(stored().sessions).toHaveLength(1));
    expect(stored().sessions[0]).toMatchObject({ completed: false, unitsDone: 5, date: '2026-11-29' });
    expect(screen.queryByText('In progress')).not.toBeInTheDocument();
  });

  it('lets today only use a lighter weight, logs it, and keeps it out of progression', async () => {
    const u = user();
    render(<App />);
    await u.click(screen.getByRole('button', { name: 'See exercises ›' }));
    const sheet = await screen.findByRole('dialog');
    await u.click(within(sheet).getByRole('button', { name: 'Decrease today\'s weight' }));
    expect(within(sheet).getByText(/Just for today. Your current weight stays 10 kg/)).toBeInTheDocument();
    expect(within(sheet).getAllByText(/7\.5 kg each/).length).toBeGreaterThan(0);
    await u.click(within(sheet).getByRole('button', { name: 'Start' }));
    await u.click(await screen.findByRole('button', { name: 'Start now' }));
    while (!screen.queryByRole('button', { name: 'Done set' })) await u.click(await screen.findByRole('button', { name: 'Skip' }));
    expect(screen.getByText('7.5')).toBeInTheDocument();
    await completeSession(u);
    await u.click(screen.getByRole('radio', { name: 'Too easy' }));
    await u.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Done for today');
    expect(stored().sessions[0]).toMatchObject({ weightOverridden: true, weightKg: 10 });
    expect(stored().settings.currentWeightKg).toBe(10);
    expect(screen.queryByText('Ready to move up')).not.toBeInTheDocument();
  });
});

async function completeSession(u: ReturnType<typeof userEvent.setup>) {
  for (let i = 0; i < 80; i++) {
    if (screen.queryByText('How did that feel?')) return;
    const doneSet = screen.queryByRole('button', { name: 'Done set' });
    const skipRest = screen.queryByRole('button', { name: 'Skip rest' });
    const skip = screen.queryByRole('button', { name: 'Skip' });
    if (doneSet) await u.click(doneSet);
    else if (skipRest) await u.click(skipRest);
    else if (skip) await u.click(skip);
    else await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  }
}

describe('progression prompts', () => {
  it('offers "Ready to move up" when the engine flags it, and Move up changes the weight', async () => {
    const u = user();
    seed({ sessions: [rated('2026-11-27', 'too_easy', [topAnchor(), topAnchor('db_bent_over_row')], { templateId: 'upper_a' })], ui: { ...defaultData().ui, welcomeDismissed: true, safetyDismissed: true } });
    render(<App />);
    expect(screen.getByText('Ready to move up')).toBeInTheDocument();
    expect(screen.getByText(/Time to try 12.5 kg/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Move up to 12.5 kg' }));
    expect(await screen.findByText('Now training with 12.5 kg.')).toBeInTheDocument();
    expect(screen.queryByText('Ready to move up')).not.toBeInTheDocument();
    expect(screen.getByText('12.5 kg dumbbells')).toBeInTheDocument();
    expect(stored().settings.currentWeightKg).toBe(12.5);
  });
  it('"Not yet" hides the card until the next session', async () => {
    const u = user();
    seed({ sessions: [rated('2026-11-27', 'too_easy', [topAnchor()], { templateId: 'upper_a' })], ui: { ...defaultData().ui, welcomeDismissed: true, safetyDismissed: true } });
    render(<App />);
    await u.click(screen.getByRole('button', { name: 'Not yet' }));
    expect(screen.queryByText('Ready to move up')).not.toBeInTheDocument();
    expect(stored().settings.currentWeightKg).toBe(10);
  });
  it('suggests easing off after repeated "too hard" sessions', async () => {
    seed({
      settings: { ...defaultData().settings, currentWeightKg: 12.5 },
      sessions: ['2026-11-25', '2026-11-26', '2026-11-27'].map((d) => log(d, { weightKg: 12.5, rating: 'too_hard', exercises: [exLog({ exerciseId: 'db_floor_press', anchor: true, sets: [{ reps: 5 }, { reps: 5 }, { reps: 5 }] })] })),
      ui: { ...defaultData().ui, welcomeDismissed: true, safetyDismissed: true },
    });
    render(<App />);
    expect(screen.getByText('Let’s ease off')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Drop to 10 kg' })).toBeInTheDocument();
  });
});

describe('today states', () => {
  it('rest day on a 3-day plan (Sunday is not scheduled)', () => {
    seed({ settings: { ...defaultData().settings, daysPerWeek: 3 }, ui: { ...defaultData().ui, welcomeDismissed: true } });
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Rest day' })).toBeInTheDocument();
    expect(screen.getByText(/Recovery is part of the program. Next up: Full Body A, tomorrow./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Optional|mobility/ })).not.toBeInTheDocument(); // Decision 12
  });
  it('shows streak and completed state from saved history', () => {
    seed({
      sessions: [23, 24, 25, 26, 27, 28, 29].map((n, i) => log(`2026-11-${n}`, { templateId: ['upper_a', 'lower_a', 'bike_intervals', 'upper_b', 'lower_b', 'full_focus', 'recovery'][i], name: 'Session', exercises: [] })),
      ui: { ...defaultData().ui, welcomeDismissed: true, safetyDismissed: true },
    });
    render(<App />);
    expect(screen.getByText('Done for today')).toBeInTheDocument();
    expect(screen.getByText('That’s 7 in a row. Nice work.')).toBeInTheDocument();
    expect(screen.getByText('7-day streak')).toBeInTheDocument();
  });
  it('warns when storage is unavailable but still works', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
    render(<App />);
    expect(screen.getByText(/Private Browsing is on, so Cadence can’t save your progress./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });
});

describe('data: export, import, reset', () => {
  it('exports a dated JSON backup (download fallback) and updates "Last backup"', async () => {
    const u = user();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    (URL as unknown as { createObjectURL: () => string }).createObjectURL = () => 'blob:x';
    (URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = () => {};
    let captured: Blob | undefined;
    (URL as unknown as { createObjectURL: (b: Blob) => string }).createObjectURL = (b) => { captured = b; return 'blob:x'; };
    seed({ sessions: [log('2026-11-27')] });
    render(<App />);
    await u.click(tab('Settings'));
    await u.click(screen.getByRole('button', { name: /Export backup/ }));
    await waitFor(() => expect(click).toHaveBeenCalled());
    const json = JSON.parse(await captured!.text());
    expect(json).toMatchObject({ app: 'cadence', schemaVersion: 2 });
    expect(json.history).toHaveLength(1);
    expect(await screen.findByText('Backup ready.')).toBeInTheDocument();
    expect(screen.getByText(/Last backup: today/)).toBeInTheDocument();
  });

  it('imports a valid backup after a preview, replacing local data', async () => {
    const u = user();
    const src = defaultData();
    src.settings = { ...src.settings, sessionLengthMin: 5, currentWeightKg: 15, daysPerWeek: 5 };
    src.sessions = [log('2026-11-20'), log('2026-11-21')];
    const file = new File([JSON.stringify(buildBackup(src, new Date('2026-11-25T10:00:00')))], 'cadence-backup.json', { type: 'application/json' });
    render(<App />);
    await u.click(tab('Settings'));
    await u.upload(screen.getByTestId('import-input'), file);
    const sheet = await screen.findByRole('dialog', { name: 'Restore this backup?' });
    expect(within(sheet).getByText(/From 25 Nov · 2 sessions/)).toBeInTheDocument();
    expect(within(sheet).getByText(/15 kg · 5 min · 5 days/)).toBeInTheDocument();
    await u.click(within(sheet).getByRole('button', { name: 'Restore backup' }));
    expect(await screen.findByText('Backup restored.')).toBeInTheDocument();
    expect(stored().settings).toMatchObject({ sessionLengthMin: 5, currentWeightKg: 15, daysPerWeek: 5 });
    expect(stored().sessions).toHaveLength(2);
  });

  it('rejects a bad file with a friendly alert and leaves data alone', async () => {
    const u = user();
    seed({ sessions: [log('2026-11-20')] });
    render(<App />);
    await u.click(tab('Settings'));
    await u.upload(screen.getByTestId('import-input'), new File(['not json at all'], 'x.json', { type: 'application/json' }));
    const alert = await screen.findByRole('alertdialog');
    expect(within(alert).getByText('Can’t read that file')).toBeInTheDocument();
    expect(within(alert).getByText('This doesn’t look like a Cadence backup.')).toBeInTheDocument();
    await u.click(within(alert).getByRole('button', { name: 'OK' }));
    expect(stored().sessions).toHaveLength(1);
    await u.upload(screen.getByTestId('import-input'), new File([JSON.stringify({ app: 'cadence', schemaVersion: 99 })], 'y.json', { type: 'application/json' }));
    expect(await screen.findByText(/from a newer version of Cadence/)).toBeInTheDocument();
  });

  it('reset clears everything after the action sheet and returns to a fresh first run', async () => {
    const u = user();
    seed({ sessions: [log('2026-11-27')], ui: { ...defaultData().ui, welcomeDismissed: true } });
    render(<App />);
    await u.click(tab('Settings'));
    await u.click(screen.getByRole('button', { name: 'Reset all data' }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText(/deletes your settings and workout history/)).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Export backup first' })).toBeInTheDocument();
    await u.click(within(sheet).getByRole('button', { name: 'Reset all data' }));
    expect(await screen.findByText('All clear. Fresh start.')).toBeInTheDocument();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(screen.getByRole('heading', { name: 'Today', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('You’re all set')).toBeInTheDocument();
  });
});

describe('install to Home Screen', () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
  const setUA = (ua: string, standalone?: boolean) => {
    Object.defineProperty(navigator, 'userAgent', { value: ua, configurable: true });
    Object.defineProperty(navigator, 'standalone', { value: standalone, configurable: true });
  };
  afterEach(() => {
    delete (navigator as unknown as Record<string, unknown>).userAgent;
    delete (navigator as unknown as Record<string, unknown>).standalone;
  });

  it('shows the install banner in iOS Safari, with steps, and remembers a dismissal for 30 days', async () => {
    const u = user();
    setUA(IPHONE, false);
    seed({ ui: { ...defaultData().ui, welcomeDismissed: true, safetyDismissed: true } });
    const first = render(<App />);
    expect(screen.getByText('Install Cadence')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: /How to install/ }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getAllByText('Add Cadence to your Home Screen').length).toBeGreaterThan(0);
    expect(within(sheet).getByText(/Choose Add to Home Screen/)).toBeInTheDocument();
    expect(within(sheet).queryByText('Started in Safari already?')).not.toBeInTheDocument(); // no history yet
    await u.click(within(sheet).getByRole('button', { name: 'Done' }));
    await u.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText('Install Cadence')).not.toBeInTheDocument();
    first.unmount();
    render(<App />);
    expect(screen.queryByText('Install Cadence')).not.toBeInTheDocument();
    expect(stored().ui.installHintDismissedAt).not.toBeNull();
  });
  it('warns about separate storage when history exists', async () => {
    const u = user();
    setUA(IPHONE, false);
    seed({ sessions: [log('2026-11-27')], ui: { ...defaultData().ui, welcomeDismissed: true, safetyDismissed: true } });
    render(<App />);
    await u.click(screen.getByRole('button', { name: /How to install/ }));
    expect(await screen.findByText('Started in Safari already?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export backup' })).toBeInTheDocument();
  });
  it('is not shown when installed (standalone) or on other platforms', () => {
    setUA(IPHONE, true);
    seed({ ui: { ...defaultData().ui, welcomeDismissed: true, safetyDismissed: true } });
    const { unmount } = render(<App />);
    expect(screen.queryByText('Install Cadence')).not.toBeInTheDocument();
    unmount();
    setUA('Mozilla/5.0 (Windows NT 10.0) Chrome/120', undefined);
    render(<App />);
    expect(screen.queryByText('Install Cadence')).not.toBeInTheDocument();
  });
  it('Settings has the Add to Home Screen row until installed', async () => {
    const u = user();
    setUA(IPHONE, false);
    render(<App />);
    await u.click(tab('Settings'));
    await u.click(screen.getByRole('button', { name: /Add to Home Screen/ }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });
});

describe('program tab states', () => {
  it('shows done, missed, today and upcoming days and the lighter-week phase', async () => {
    const u = user();
    // Thursday 26 Nov: done Mon+Wed, missed Tue; Sunday 29 Nov is "today"
    seed({
      settings: { ...defaultData().settings, daysPerWeek: 5 },
      sessions: [log('2026-11-23', { templateId: 'upper_a' }), log('2026-11-25', { templateId: 'lower_a' })],
      ui: { ...defaultData().ui, welcomeDismissed: true, safetyDismissed: true },
    });
    vi.setSystemTime(new Date('2026-11-26T09:00:00'));
    render(<App />);
    await u.click(tab('Program'));
    expect(screen.getByRole('button', { name: /Monday, Press & Row/ })).toBeInTheDocument();
    expect(screen.getByText('Missed – no stress')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Thursday, .*, today/ })).toBeInTheDocument();
    expect(screen.getAllByText('Rest').length).toBe(2); // Sat + Sun on a 5-day plan
    await u.click(screen.getByRole('button', { name: /Monday, Press & Row/ }));
    expect(await screen.findByText(/Completed/)).toBeInTheDocument();
  });
});

describe('design review fixes', () => {
  const quiet = { ...defaultData().ui, welcomeDismissed: true, safetyDismissed: true };

  it('rep logger defaults to last session at the same weight, else the bottom of the range', async () => {
    const u = user();
    seed({ ui: quiet, sessions: [log('2026-11-28', { templateId: 'recovery', exercises: [exLog({ exerciseId: 'db_floor_press', anchor: true, weightKg: 10, sets: [{ reps: 12 }, { reps: 11 }, { reps: 10 }] })] })] });
    render(<App />);
    await u.click(screen.getByRole('button', { name: 'Start' }));
    await u.click(await screen.findByRole('button', { name: 'Start now' }));
    while (!screen.queryByRole('button', { name: 'Done set' })) await u.click(await screen.findByRole('button', { name: 'Skip' }));
    await u.click(screen.getByRole('button', { name: 'Done set' }));
    expect(await screen.findByText('12', { selector: '[aria-live="polite"]' })).toBeInTheDocument();
    // the reps control is above the ring in the rest layout so it never needs scrolling
    const logger = screen.getByText('Reps you did');
    const timer = screen.getByRole('timer');
    expect(logger.compareDocumentPosition(timer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('today\'s weight can only go lower than the current weight', async () => {
    const u = user();
    seed({ ui: quiet });
    render(<App />);
    await u.click(screen.getByRole('button', { name: 'See exercises ›' }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByRole('button', { name: 'Increase today\'s weight' })).toBeDisabled();
    await u.click(within(sheet).getByRole('button', { name: 'Decrease today\'s weight' }));
    await u.click(within(sheet).getByRole('button', { name: 'Increase today\'s weight' }));
    expect(within(sheet).getByRole('button', { name: 'Increase today\'s weight' })).toBeDisabled();
  });

  it('per-exercise feel shows no selection until the user chooses', async () => {
    const u = user();
    render(<App />);
    await completeWorkout(u);
    await u.click(screen.getByRole('button', { name: /Fine-tune by exercise/ }));
    const groups = screen.getAllByRole('radiogroup').filter((g) => /feel$/.test(g.getAttribute('aria-label') ?? ''));
    expect(groups.length).toBe(3);
    for (const g of groups) for (const r of within(g).getAllByRole('radio')) expect(r).not.toBeChecked();
    await u.click(within(groups[0]).getByRole('radio', { name: 'Hard' }));
    expect(within(groups[0]).getByRole('radio', { name: 'Hard' })).toBeChecked();
  });

  it('sheet buttons do not capture the pointer, so mouse clicks reach them', async () => {
    const u = user();
    const capture = vi.fn();
    Element.prototype.setPointerCapture = capture;
    seed({ ui: quiet });
    render(<App />);
    await u.click(screen.getByRole('button', { name: 'See exercises ›' }));
    const sheet = await screen.findByRole('dialog');
    await u.click(within(sheet).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(capture).not.toHaveBeenCalled();
  });

  it('rest adjust uses 5 s steps on short rests', async () => {
    const u = user();
    render(<App />);
    await u.click(screen.getByRole('button', { name: 'Start' }));
    await u.click(await screen.findByRole('button', { name: 'Start now' }));
    while (!screen.queryByRole('button', { name: 'Done set' })) await u.click(await screen.findByRole('button', { name: 'Skip' }));
    await u.click(screen.getByRole('button', { name: 'Done set' }));
    expect(await screen.findByRole('button', { name: 'Add 5 seconds of rest' })).toBeInTheDocument();
  });

  it('first-run Program hides pre-start days', async () => {
    const u = user();
    render(<App />);
    await u.click(tab('Program'));
    expect(screen.queryByText('Before you started')).not.toBeInTheDocument();
  });

  it('Settings offers "Restore from a backup" at the top on first run only', async () => {
    const u = user();
    const first = render(<App />);
    await u.click(tab('Settings'));
    const restore = screen.getByRole('button', { name: 'Restore from a backup' });
    const heading = screen.getByRole('heading', { name: 'Settings', level: 1 });
    expect(heading.compareDocumentPosition(restore) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('button', { name: /Export backup/ }).compareDocumentPosition(restore) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    first.unmount();
    seed({ sessions: [log('2026-11-27')], ui: quiet });
    render(<App />);
    await u.click(tab('Settings'));
    expect(screen.queryByRole('button', { name: 'Restore from a backup' })).not.toBeInTheDocument();
  });

  it('player sheets and alerts render inside the dark player theme', async () => {
    const u = user();
    render(<App />);
    await u.click(screen.getByRole('button', { name: 'Start' }));
    await u.click(await screen.findByRole('button', { name: 'Start now' }));
    while (!screen.queryByRole('button', { name: 'Done set' })) await u.click(await screen.findByRole('button', { name: 'Skip' }));
    const player = screen.getByTestId('player');
    expect(player).toHaveClass('theme-shadow');
    await u.click(screen.getByRole('button', { name: /Today's weight/ }));
    expect(player.contains(await screen.findByRole('dialog'))).toBe(true);
    await u.click(screen.getByRole('button', { name: 'Done' }));
    await u.click(screen.getByRole('button', { name: 'Pause workout' }));
    await u.click(screen.getByRole('button', { name: 'End workout' }));
    expect(player.contains(await screen.findByRole('alertdialog'))).toBe(true);
  });

  it('paused overlay is opaque, makes the player behind inert, and Resume is a full lime CTA', async () => {
    const u = user();
    render(<App />);
    await u.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('button', { name: 'Start now' });
    await u.click(screen.getByRole('button', { name: 'Pause workout' }));
    const overlay = screen.getByTestId('paused-overlay');
    expect(overlay.className).toMatch(/\bbg-canvas\b/);
    expect(overlay.className).not.toMatch(/bg-canvas\/|backdrop|opacity/);
    expect(screen.getByTestId('player-content')).toHaveAttribute('inert');
    expect(overlay.contains(screen.getByRole('button', { name: 'Resume' }))).toBe(true);
    expect(screen.getByRole('button', { name: 'Resume' }).className).toMatch(/\bbg-cta\b/);
    expect(screen.getByRole('button', { name: 'Resume' }).parentElement!.closest('[class*="opacity"]')).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Resume' }));
    expect(screen.queryByTestId('paused-overlay')).not.toBeInTheDocument();
    expect(screen.getByTestId('player-content')).not.toHaveAttribute('inert');
  });

  it('the Today wordmark is not inside a backdrop-filter element', () => {
    render(<App />);
    const mark = screen.getByRole('img', { name: 'Cadence' });
    expect(mark.closest('[class*="backdrop"]')).toBeNull();
    // At the top of the page no blur layer exists at all (WebKit mis-renders backdrop-filter at opacity 0).
    expect(screen.queryByTestId('nav-blur')).toBeNull();
    // ...and the bar itself is a solid page-coloured surface, so iOS standalone mode doesn't blur the top edge over the wordmark.
    expect(mark.closest('.sticky')!.className).toMatch(/(?<![-\w/])bg-bg(?![-\w/])/);
    // Nothing between the wordmark and the root is transformed or filtered.
    let el: HTMLElement | null = mark;
    while (el) { expect(el.className).not.toMatch(/(?<![-\w])(transform|filter|blur|scale|will-change)/); el = el.parentElement; }
  });

  it('Settings shows the app version with the build id', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('tab', { name: /settings/i }));
    expect(screen.getByText(/^\d+\.\d+\.\d+ \(.+\)$/)).toBeInTheDocument();
  });

  it('marks <html> while the player is open so a service-worker update never reloads mid-workout', () => {
    render(<App />);
    expect(document.documentElement.hasAttribute('data-player-open')).toBe(false);
    fireEvent.click(screen.getAllByRole('button', { name: /^start$/i })[0]);
    expect(document.documentElement.hasAttribute('data-player-open')).toBe(true);
  });

  it('the document scrolls natively: no inner scroller or overscroll lock on the page', () => {
    render(<App />);
    const main = screen.getByRole('tabpanel');
    expect(main.className).not.toMatch(/overflow|overscroll/);
    let el: HTMLElement | null = main;
    while (el) { expect(el.className).not.toMatch(/overscroll-(y-)?none|(?<![-\w])h-\[100dvh\]/); el = el.parentElement; }
    const css = readFileSync(join(process.cwd(), 'src/index.css'), 'utf8');
    const block = css.match(/html, body \{[^}]*\}/)![0];
    expect(block).not.toMatch(/overscroll-behavior/);
    expect(block).toMatch(/background: rgb\(var\(--bg\)\)/);
  });
});

describe('equipment settings', () => {
  const quiet = { ...defaultData().ui, welcomeDismissed: true, safetyDismissed: true };
  const setEquip = (equipment: { dumbbells: boolean; bike: boolean }) =>
    seed({ ui: quiet, settings: { ...defaultData().settings, equipment } });
  it('with the bike off, no screen mentions the bike (Today summary, Program week, session names)', async () => {
    // Yesterday was Lower A, so the rotation puts Bike Intervals on today.
    seed({ ui: quiet, sessions: [log(isoDaysAgo(1), { templateId: 'lower_a', name: 'Lower A' })], settings: { ...defaultData().settings, equipment: { dumbbells: false, bike: false } } });
    render(<App />);
    expect(screen.getAllByText('Cardio Intervals').length).toBeGreaterThan(0);
    expect(screen.getByText(/no-equipment cardio/)).toBeInTheDocument();
    const noBike = (root: HTMLElement) => expect(root.textContent ?? '').not.toMatch(/\b(bike|spin)\b/i);
    noBike(document.body);
    fireEvent.click(screen.getByRole('tab', { name: /program/i }));
    noBike(document.body);
  });

  it('Settings has an Equipment section (both on by default) and toggles persist across a relaunch', async () => {
    const u = user();
    const first = render(<App />);
    await u.click(tab('Settings'));
    expect(screen.getByRole('switch', { name: 'Dumbbells' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Exercise bike' })).toBeChecked();
    expect(screen.getByText(/Travelling\? Turn off what you don't have and today's session adapts/)).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: /mat/i })).not.toBeInTheDocument();
    await u.click(screen.getByRole('switch', { name: 'Dumbbells' }));
    expect(stored().settings.equipment).toEqual({ dumbbells: false, bike: true });
    first.unmount();
    render(<App />);
    expect(screen.getByTestId('equipment-chip')).toHaveTextContent('Bodyweight only');
    await u.click(tab('Settings'));
    expect(screen.getByRole('switch', { name: 'Dumbbells' })).not.toBeChecked();
    expect(screen.getByRole('switch', { name: 'Exercise bike' })).toBeChecked();
  });

  it('Today shows the matching chip for each combination and no chip when all kit is on', () => {
    setEquip({ dumbbells: true, bike: true });
    const a = render(<App />);
    expect(screen.queryByTestId('equipment-chip')).not.toBeInTheDocument();
    a.unmount();
    setEquip({ dumbbells: true, bike: false });
    const b = render(<App />);
    expect(screen.getByTestId('equipment-chip')).toHaveTextContent('No bike');
    b.unmount();
    setEquip({ dumbbells: false, bike: false });
    render(<App />);
    expect(screen.getByTestId('equipment-chip')).toHaveTextContent('Bodyweight only · No bike');
  });

  it('a bodyweight Today has no kg text and a bodyweight session in the overview', async () => {
    const u = user();
    setEquip({ dumbbells: false, bike: true });
    render(<App />);
    expect(screen.queryByText(/kg dumbbells/)).not.toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'See exercises ›' }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).queryByText(/\bkg\b/)).not.toBeInTheDocument();
    expect(within(sheet).queryByText(/Today's weight/)).not.toBeInTheDocument();
    expect(within(sheet).queryByText('Dumbbell Floor Press')).not.toBeInTheDocument();
  });

  it('"I\'m back - turn on" restores everything and Undo brings the travel setup back', async () => {
    const u = user();
    setEquip({ dumbbells: false, bike: false });
    render(<App />);
    await u.click(screen.getByRole('button', { name: /I’m back - turn on/ }));
    expect(screen.queryByTestId('equipment-chip')).not.toBeInTheDocument();
    expect(stored().settings.equipment).toEqual({ dumbbells: true, bike: true });
    expect(screen.getByText('10 kg dumbbells')).toBeInTheDocument();
    await u.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(screen.getByTestId('equipment-chip')).toHaveTextContent('Bodyweight only · No bike');
    expect(stored().settings.equipment).toEqual({ dumbbells: false, bike: false });
  });

  it('Program reflects the substitutions', async () => {
    const u = user();
    setEquip({ dumbbells: false, bike: true });
    render(<App />);
    await u.click(tab('Program'));
    await u.click(screen.getByRole('button', { name: /Sunday, .*today/ }));
    const d = await screen.findByRole('dialog');
    expect(within(d).queryByText(/Dumbbell/)).not.toBeInTheDocument();
    expect(within(d).queryByText(/\bkg\b/)).not.toBeInTheDocument();
  });

  it('turning kit off mid-workout does not change the active session; the next one adapts', async () => {
    const u = user();
    seed({ ui: quiet });
    const first = render(<App />);
    await u.click(screen.getByRole('button', { name: 'Start' }));
    await u.click(await screen.findByRole('button', { name: 'Start now' }));
    while (!screen.queryByRole('button', { name: 'Done set' })) await u.click(await screen.findByRole('button', { name: 'Skip' }));
    expect(screen.getByRole('heading', { name: 'Dumbbell Floor Press' })).toBeInTheDocument();
    first.unmount();
    // the user flips the switch (storage is the source of truth between launches)
    const d = stored();
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...d, settings: { ...d.settings, equipment: { dumbbells: false, bike: true } } }));
    render(<App />);
    await u.click(screen.getByRole('button', { name: 'Resume' }));
    expect(await screen.findByRole('heading', { name: 'Dumbbell Floor Press' })).toBeInTheDocument();
    expect(screen.getByText('kg each')).toBeInTheDocument();
  });

  it('logs the equipment snapshot and keeps a bodyweight session out of readiness while still counting it', async () => {
    const u = user();
    setEquip({ dumbbells: false, bike: true });
    render(<App />);
    await completeWorkout(u);
    await u.click(screen.getByRole('radio', { name: 'Too easy' }));
    await u.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Done for today');
    expect(stored().sessions[0].equipment).toEqual({ dumbbells: false, bike: true });
    expect(screen.queryByText('Ready to move up')).not.toBeInTheDocument();
    expect(stored().settings.currentWeightKg).toBe(10);
    await u.click(tab('Progress'));
    expect(screen.getByText('1 of 7 sessions')).toBeInTheDocument(); // still counted
  }, 60000);

  it('after 28+ days of bodyweight training, dumbbells back on suggests one increment down', () => {
    const t = { dumbbells: false, bike: true };
    seed({
      ui: quiet,
      sessions: [log('2026-10-20'), ...['2026-11-20', '2026-11-25', '2026-11-28'].map((d) => log(d, { equipment: t, exercises: [] }))],
    });
    render(<App />);
    expect(screen.getByText('Let’s ease off')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Drop to 7.5 kg' })).toBeInTheDocument();
  });
  it('after 7-27 days it only eases the first session (no weight change)', () => {
    const t = { dumbbells: false, bike: true };
    seed({ ui: quiet, sessions: [log('2026-11-10'), ...['2026-11-20', '2026-11-28'].map((d) => log(d, { equipment: t, exercises: [] }))] });
    render(<App />);
    expect(screen.queryByText('Let’s ease off')).not.toBeInTheDocument();
  });
});
