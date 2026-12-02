import { describe, expect, it } from 'vitest';
import { applySessionToProgress } from '../src/engine/progression';
import {
  ACTIVE_KEY, SCHEMA_VERSION, STORAGE_KEY, backupFilename, buildBackup, defaultData, loadActive, loadData, migrate, parseBackup, saveData, sanitizeData, sanitizeSettings,
} from '../src/state/storage';
import { exLog, log } from './helpers';

describe('defaults', () => {
  it('match the product brief', () => {
    expect(defaultData().settings).toEqual({
      sessionLengthMin: 10, daysPerWeek: 7, focusAreas: ['chest', 'back', 'shoulders', 'arms', 'legs', 'core'],
      startWeightKg: 10, currentWeightKg: 10, maxWeightKg: 24, incrementKg: 2.5, timerSounds: true,
      equipment: { dumbbells: true, bike: true },
    });
  });
});

describe('loading', () => {
  it('first run when nothing is stored', () => {
    const r = loadData();
    expect(r.firstRun).toBe(true);
    expect(r.storageOk).toBe(true);
    expect(r.data).toEqual(defaultData());
  });
  it('round-trips through localStorage', () => {
    const d = defaultData();
    d.settings.sessionLengthMin = 5;
    d.sessions = [log('2026-11-02')];
    expect(saveData(d)).toBe(true);
    const r = loadData();
    expect(r.firstRun).toBe(false);
    expect(r.data.settings.sessionLengthMin).toBe(5);
    expect(r.data.sessions).toHaveLength(1);
  });
  it('survives corrupt JSON, wrong types and missing fields', () => {
    for (const bad of ['{not json', 'null', '42', '"str"', '[]', '{"schemaVersion":"x"}', '{}', '{"schemaVersion":1,"settings":7,"sessions":"no"}']) {
      localStorage.setItem(STORAGE_KEY, bad);
      expect(() => loadData()).not.toThrow();
      const r = loadData();
      expect(r.data.settings.sessionLengthMin).toBe(10);
      expect(Array.isArray(r.data.sessions)).toBe(true);
    }
  });
  it('ignores data from a newer schema rather than misreading it', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...defaultData(), schemaVersion: SCHEMA_VERSION + 1 }));
    expect(loadData().firstRun).toBe(true);
  });
  it('reports unavailable storage (e.g. Private Browsing) and keeps working', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('quota', 'QuotaExceededError'); });
    const r = loadData();
    expect(r.storageOk).toBe(false);
    expect(r.data).toEqual(defaultData());
    expect(saveData(defaultData())).toBe(false);
    spy.mockRestore();
  });
});

describe('sanitising', () => {
  it('clamps and coerces settings', () => {
    const s = sanitizeSettings({ sessionLengthMin: 7, daysPerWeek: 99, focusAreas: ['legs', 'nonsense'], startWeightKg: -5, currentWeightKg: 'x', incrementKg: 3, maxWeightKg: 'no', timerSounds: 'yes' });
    expect(s).toMatchObject({ sessionLengthMin: 10, daysPerWeek: 7, focusAreas: ['legs'], startWeightKg: 1, incrementKg: 2.5, timerSounds: true });
    expect(s.currentWeightKg).toBe(1);
    expect(sanitizeSettings({ maxWeightKg: null }).maxWeightKg).toBeNull();
    expect(sanitizeSettings({}).maxWeightKg).toBe(24);
    expect(sanitizeSettings({ focusAreas: [] }).focusAreas).toHaveLength(6);
  });
  it('drops malformed sessions and duplicates, keeps good ones', () => {
    const good = log('2026-11-02');
    const d = sanitizeData({ settings: {}, sessions: [good, good, { id: 1 }, null, { id: 'x', date: 'yesterday' }, { ...good, id: 'b', exercises: [null, { exerciseId: 'db_curl', sets: [{ reps: 'NaN' }, { reps: 8 }] }] }] });
    expect(d.sessions.map((s) => s.id)).toEqual([good.id, 'b']);
    expect(d.sessions[1].exercises).toHaveLength(1);
    expect(d.sessions[1].exercises[0].sets).toEqual([{}, { reps: 8 }]);
  });
  it('sanitises progression state maps', () => {
    const d = sanitizeData({ progress: { offsets: { a: 99, b: 'x' }, swaps: { a: 'b', c: 3 }, ladders: 5, counters: { a: { top: 2, miss: 'q' } } } });
    expect(d.progress.offsets).toEqual({ a: 2 });
    expect(d.progress.swaps).toEqual({ a: 'b' });
    expect(d.progress.ladders).toEqual({});
    expect(d.progress.counters.a).toEqual({ top: 2, miss: 0 });
  });
});

describe('migrations', () => {
  it('runs each step in order up to the target version', () => {
    const steps = { 1: (d: Record<string, unknown>) => ({ ...d, schemaVersion: 2, a: 1 }), 2: (d: Record<string, unknown>) => ({ ...d, schemaVersion: 3, b: 2 }) };
    const r = migrate({ schemaVersion: 1 }, 3, steps);
    expect(r).toEqual({ ok: true, data: { schemaVersion: 3, a: 1, b: 2 } });
  });
  it('rejects newer, missing-step and invalid versions', () => {
    expect(migrate({ schemaVersion: 5 }, 2, {})).toEqual({ ok: false, reason: 'newer' });
    expect(migrate({ schemaVersion: 1 }, 2, {})).toEqual({ ok: false, reason: 'invalid' });
    expect(migrate({ schemaVersion: 0 })).toEqual({ ok: false, reason: 'invalid' });
    expect(migrate({})).toEqual({ ok: false, reason: 'invalid' });
    expect(migrate('x')).toEqual({ ok: false, reason: 'invalid' });
  });
});

describe('backup export / import', () => {
  const sample = () => {
    const d = defaultData();
    d.settings = { ...d.settings, sessionLengthMin: 5, daysPerWeek: 4, currentWeightKg: 12.5, focusAreas: ['chest', 'arms'], timerSounds: false, maxWeightKg: null };
    d.sessions = [log('2026-11-02'), log('2026-11-03', { bonus: true }), log('2026-11-04', { exercises: [exLog({ exerciseId: 'plank', type: 'time', usesWeight: false, weightKg: null, sets: [{ seconds: 30 }, { skipped: true }] })] })];
    d.progress = applySessionToProgress(d.progress, log('2026-11-04', { exercises: [exLog({ exerciseId: 'pushup', usesWeight: false, sets: [{ reps: 15 }] })] })).progress;
    d.ui = { ...d.ui, welcomeDismissed: true, lastBackupAt: 123 };
    return d;
  };
  it('round-trips everything (settings, progress, history, ui)', () => {
    const d = sample();
    const json = JSON.stringify(buildBackup(d, new Date('2026-11-29T10:00:00Z')));
    const r = parseBackup(json);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data).toEqual(d);
    expect(r.summary).toMatchObject({ sessions: 2, weightKg: 12.5, sessionLengthMin: 5, daysPerWeek: 4 });
    expect(r.summary.exportedAt).toBe('2026-11-29T10:00:00.000Z');
  });
  it('uses a dated filename and the documented envelope', () => {
    expect(backupFilename(new Date(2026, 10, 29))).toBe('cadence-backup-2026-11-29.json');
    const b = buildBackup(defaultData());
    expect(b).toMatchObject({ app: 'cadence', schemaVersion: SCHEMA_VERSION });
    expect(Object.keys(b)).toEqual(expect.arrayContaining(['exportedAt', 'settings', 'history', 'progress']));
  });
  it('rejects non-Cadence, corrupt and newer files without throwing', () => {
    expect(parseBackup('garbage')).toEqual({ ok: false, reason: 'invalid' });
    expect(parseBackup('{"app":"other","schemaVersion":1}')).toEqual({ ok: false, reason: 'invalid' });
    expect(parseBackup('[]')).toEqual({ ok: false, reason: 'invalid' });
    expect(parseBackup(JSON.stringify({ app: 'cadence' }))).toEqual({ ok: false, reason: 'invalid' });
    expect(parseBackup(JSON.stringify({ app: 'cadence', schemaVersion: 99 }))).toEqual({ ok: false, reason: 'newer' });
  });
  it('sanitises a hand-edited backup instead of trusting it', () => {
    const r = parseBackup(JSON.stringify({ app: 'cadence', schemaVersion: 1, settings: { sessionLengthMin: 5, currentWeightKg: 9999 }, history: 'nope' }));
    expect(r.ok && r.data.settings.currentWeightKg).toBe(50);
    expect(r.ok && r.data.sessions).toEqual([]);
  });
});

describe('active session persistence', () => {
  it('ignores garbage', () => {
    localStorage.setItem(ACTIVE_KEY, '{oops');
    expect(loadActive(() => ({}))).toBeNull();
    localStorage.setItem(ACTIVE_KEY, '{"a":1}');
    expect(loadActive((r) => (typeof r === 'object' ? { ok: true } : null))).toEqual({ ok: true });
  });
});
