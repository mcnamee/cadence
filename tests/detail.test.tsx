import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { exerciseById } from '../src/engine/program';
import { STORAGE_KEY, defaultData, type AppData } from '../src/state/storage';
import { exLog, log } from './helpers';

// Sunday 29 Nov 2026
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-11-29T09:00:00')); });
afterEach(() => vi.useRealTimers());

const quiet = { ...defaultData().ui, welcomeDismissed: true, safetyDismissed: true };
const seed = (over: Partial<AppData> = {}) => localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...defaultData(), ui: quiet, ...over }));
const user = () => userEvent.setup();
const detail = () => screen.findByTestId('exercise-detail');

describe('exercise detail sheet', () => {
  it('See exercises -> tap a row -> picture, prescription, cues, safety and alternatives', async () => {
    const u = user();
    seed();
    render(<App />);
    await u.click(screen.getByRole('button', { name: 'See exercises ›' }));
    const list = await screen.findByRole('dialog');
    await u.click(within(list).getByRole('button', { name: /Dumbbell Floor Press/ }));
    const d = await detail();
    const fp = exerciseById.db_floor_press;
    expect(within(d).getByRole('heading', { name: fp.name, level: 2 })).toBeInTheDocument();
    expect(within(d).getByRole('img', { name: `${fp.name} - start and end position` })).toBeInTheDocument();
    expect(within(d).getByText(/3 × 8–15/)).toBeInTheDocument();
    expect(within(d).getByText(/10 kg each/)).toBeInTheDocument();
    expect(within(d).getByText(/Stop when you could do about 3 more good reps/)).toBeInTheDocument();
    for (const c of fp.cues) expect(within(d).getByText(c)).toBeInTheDocument();
    expect(within(d).getByText(fp.safety)).toBeInTheDocument();
    expect(within(d).getByText('Easier')).toBeInTheDocument();
    expect(within(d).getByText(exerciseById.pushup_knee.name)).toBeInTheDocument();
    // closes with the close button, leaving the list open underneath
    await u.click(within(screen.getAllByRole('dialog').at(-1)!).getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('exercise-detail')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('alternatives are links: tap one to see its picture and cues, then go back', async () => {
    const u = user();
    seed();
    render(<App />);
    await u.click(screen.getByRole('button', { name: 'See exercises ›' }));
    const list = await screen.findByRole('dialog');
    await u.click(within(list).getByRole('button', { name: /Dumbbell Floor Press/ }));
    let d = await detail();
    const knee = exerciseById.pushup_knee;
    await u.click(within(d).getByRole('button', { name: new RegExp(`Easier alternative: ${knee.name}`) }));
    d = await detail();
    expect(within(d).getByRole('heading', { name: knee.name, level: 2 })).toBeInTheDocument();
    expect(within(d).getByText('Alternative')).toBeInTheDocument();
    expect(within(d).getByRole('img', { name: `${knee.name} - start and end position` })).toBeInTheDocument();
    for (const c of knee.cues) expect(within(d).getByText(c)).toBeInTheDocument();
    expect(within(d).queryByText(/10 kg each/)).not.toBeInTheDocument(); // the session prescription is not shown for an alternative
    await u.click(within(d).getByRole('button', { name: /Back to Dumbbell Floor Press/ }));
    d = await detail();
    expect(within(d).getByRole('heading', { name: exerciseById.db_floor_press.name, level: 2 })).toBeInTheDocument();
    expect(within(d).getByText(/10 kg each/)).toBeInTheDocument();
  });

  it('rows have a chevron and a 44pt tap target', async () => {
    const u = user();
    seed();
    render(<App />);
    await u.click(screen.getByRole('button', { name: 'See exercises ›' }));
    const row = within(await screen.findByRole('dialog')).getByRole('button', { name: /Dumbbell Floor Press/ });
    expect(row.className).toMatch(/min-h-\[56px\]/);
    expect(row.querySelector('svg')).not.toBeNull();
  });

  it('Program day sheets (today and next week) open the detail', async () => {
    const u = user();
    seed();
    render(<App />);
    await u.click(screen.getByRole('tab', { name: 'Program' }));
    await u.click(screen.getByRole('button', { name: /Sunday, .*today/ }));
    await u.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Dumbbell Floor Press/ }));
    expect(await detail()).toBeInTheDocument();
  });

  it('Up next -> day preview -> exercise detail', async () => {
    const u = user();
    seed();
    render(<App />);
    await u.click(screen.getByRole('button', { name: /Mon.*Squat & Hinge|Mon/ }));
    const preview = await screen.findByTestId('day-preview');
    await u.click(within(preview).getByRole('button', { name: /Goblet Squat/ }));
    const d = await detail();
    expect(within(d).getByText(exerciseById.db_goblet_squat.safety)).toBeInTheDocument();
  });

  it('rest-day card links to the next session and its exercises', async () => {
    const u = user();
    seed({ settings: { ...defaultData().settings, daysPerWeek: 3 } });
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Rest day' })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: /See next session/ }));
    const preview = await screen.findByTestId('day-preview');
    expect(within(preview).getAllByRole('button').length).toBeGreaterThan(0);
    await u.click(within(preview).getAllByRole('button')[0]);
    expect(await detail()).toBeInTheDocument();
  });

  it('completed-session summary rows open the detail with what was done', async () => {
    const u = user();
    seed({ sessions: [log('2026-11-29', { exercises: [exLog({ exerciseId: 'db_floor_press', name: 'Dumbbell Floor Press', anchor: true, sets: [{ reps: 12 }, { reps: 10 }] })] })] });
    render(<App />);
    await u.click(screen.getByRole('button', { name: /View summary/ }));
    await u.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Dumbbell Floor Press/ }));
    const d = await detail();
    expect(within(d).getByText(/You did: 12 reps · 10 reps at 10 kg/)).toBeInTheDocument();
    expect(within(d).getByRole('img', { name: /start and end position/ })).toBeInTheDocument();
  });

  it('shows what the session actually contains when dumbbells are off', async () => {
    const u = user();
    seed({ settings: { ...defaultData().settings, equipment: { dumbbells: false, bike: true } } });
    render(<App />);
    await u.click(screen.getByRole('button', { name: 'See exercises ›' }));
    const list = await screen.findByRole('dialog');
    expect(within(list).queryByRole('button', { name: /Dumbbell Floor Press/ })).not.toBeInTheDocument();
    await u.click(within(list).getByRole('button', { name: /^1\s*Push-up/ }));
    const d = await detail();
    expect(within(d).getByRole('heading', { name: 'Push-up', level: 2 })).toBeInTheDocument();
    expect(within(d).getByText(/bodyweight/)).toBeInTheDocument();
    expect(within(d).queryByText(/\bkg\b/)).not.toBeInTheDocument();
  });

  it('bike-off cardio day lists the low-impact segments, deduped, and each opens a detail with its picture', async () => {
    const u = user();
    seed({
      settings: { ...defaultData().settings, equipment: { dumbbells: true, bike: false } },
      sessions: [log('2026-11-28', { templateId: 'lower_a', exercises: [] })],
    });
    render(<App />);
    await u.click(screen.getByRole('button', { name: 'See exercises ›' }));
    const list = await screen.findByRole('dialog');
    expect(within(list).queryByText('Easy Bike')).not.toBeInTheDocument();
    const names = within(list).getAllByRole('button').map((b) => b.textContent ?? '');
    expect(names.filter((n) => /Skater/.test(n))).toHaveLength(1); // 4 hard intervals, one row
    expect(names.some((n) => /4 × 0:30/.test(n))).toBe(true);
    await u.click(within(list).getByRole('button', { name: new RegExp(exerciseById.march_in_place.name) }));
    const d = await detail();
    for (const c of exerciseById.march_in_place.cues) expect(within(d).getByText(c)).toBeInTheDocument();
    expect(within(d).getByRole('img', { name: /March in Place - start and end position/ })).toBeInTheDocument();
  });

  it('recovery day lists its mobility moves and a move opens its cues', async () => {
    const u = user();
    seed({ sessions: [log('2026-11-28', { templateId: 'full_focus', exercises: [] })] });
    render(<App />);
    expect(screen.getByText('Light day. Keep it easy.')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'See exercises ›' }));
    const list = await screen.findByRole('dialog');
    await u.click(within(list).getByRole('button', { name: /Cat-Cow/ }));
    const d = await detail();
    for (const c of exerciseById.cat_cow.cues) expect(within(d).getByText(c)).toBeInTheDocument();
  });

  it('an exercise with no approved picture (child\'s pose) shows its cues and no image card', async () => {
    const u = user();
    seed({ sessions: [log('2026-11-28', { templateId: 'full_focus', exercises: [] })] });
    render(<App />);
    await u.click(screen.getByRole('button', { name: 'See exercises ›' }));
    const list = await screen.findByRole('dialog');
    await u.click(within(list).getByRole('button', { name: /Child/ }));
    const d = await detail();
    for (const c of exerciseById.childs_pose.cues) expect(within(d).getByText(c)).toBeInTheDocument();
    expect(within(d).queryByTestId('illustration-detail')).not.toBeInTheDocument();
    expect(within(d).queryByRole('img')).not.toBeInTheDocument();
  });
});
