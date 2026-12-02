import { program } from '../engine/program';
import { emptyProgress, type ProgressState } from '../engine/session';
import type { LoggedExercise, LoggedSet, SessionLog } from '../engine/log';
import { GROUP_IDS, type DaysPerWeek, type GroupId, type Rating, type Settings } from '../engine/types';

export const STORAGE_KEY = 'cadence.data';
export const ACTIVE_KEY = 'cadence.active';
/** Bump when the stored shape changes and add a step to MIGRATIONS. */
export const SCHEMA_VERSION = 2;

export interface UiState {
  welcomeDismissed: boolean;
  safetyDismissed: boolean;
  sprintAck: boolean;
  wakeTipShown: boolean;
  cuesOpen: boolean;
  installHintDismissedAt: number | null;
  lastBackupAt: number | null;
  backupNudgeDismissedAt: number | null;
  /** Session count at which "Not yet" was tapped on the progression card. */
  progressionDismissedAt: number | null;
}
export interface AppData {
  schemaVersion: number;
  settings: Settings;
  progress: ProgressState;
  sessions: SessionLog[];
  ui: UiState;
}

export const defaultUi = (): UiState => ({
  welcomeDismissed: false, safetyDismissed: false, sprintAck: false, wakeTipShown: false, cuesOpen: false,
  installHintDismissedAt: null, lastBackupAt: null, backupNudgeDismissedAt: null, progressionDismissedAt: null,
});

export function defaultSettings(): Settings {
  const d = program.defaults;
  return {
    sessionLengthMin: d.sessionLengthMin === 5 ? 5 : 10,
    daysPerWeek: d.daysPerWeek as DaysPerWeek,
    focusAreas: [...GROUP_IDS],
    startWeightKg: d.startWeightKg,
    currentWeightKg: d.currentWeightKg,
    maxWeightKg: d.maxWeightKg ?? d.suggestedMaxWeightKg,
    incrementKg: d.incrementKg,
    timerSounds: true,
    equipment: { dumbbells: true, bike: true },
  };
}
export const defaultData = (): AppData => ({
  schemaVersion: SCHEMA_VERSION, settings: defaultSettings(), progress: emptyProgress(), sessions: [], ui: defaultUi(),
});

// ---------------- safe coercion helpers ----------------
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback: number, min = -Infinity, max = Infinity): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const RATINGS: Rating[] = ['too_easy', 'just_right', 'too_hard'];
const rating = (v: unknown): Rating | null => (RATINGS.includes(v as Rating) ? (v as Rating) : null);
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function sanitizeEquipment(raw: unknown): { dumbbells: boolean; bike: boolean } {
  const o = isObj(raw) ? raw : {};
  return { dumbbells: bool(o.dumbbells, true), bike: bool(o.bike, true) };
}

export function sanitizeSettings(raw: unknown): Settings {
  const d = defaultSettings();
  if (!isObj(raw)) return d;
  const increment = [1, 2, 2.5, 5].includes(raw.incrementKg as number) ? (raw.incrementKg as number) : d.incrementKg;
  const days = num(raw.daysPerWeek, d.daysPerWeek, 3, 7);
  const focus = Array.isArray(raw.focusAreas) ? (raw.focusAreas.filter((g) => GROUP_IDS.includes(g as GroupId)) as GroupId[]) : d.focusAreas;
  const start = num(raw.startWeightKg, d.startWeightKg, 1, 50);
  const max = raw.maxWeightKg === null ? null : numOrNull(raw.maxWeightKg);
  return {
    sessionLengthMin: raw.sessionLengthMin === 5 ? 5 : 10,
    daysPerWeek: Math.round(days) as DaysPerWeek,
    focusAreas: focus.length ? [...new Set(focus)] : d.focusAreas,
    startWeightKg: start,
    currentWeightKg: num(raw.currentWeightKg, start, 1, 50),
    maxWeightKg: raw.maxWeightKg === undefined ? d.maxWeightKg : max === null ? null : Math.max(1, Math.min(100, max)),
    incrementKg: increment,
    timerSounds: bool(raw.timerSounds, d.timerSounds),
    equipment: sanitizeEquipment(raw.equipment),
  };
}

function sanitizeProgress(raw: unknown): ProgressState {
  const out = emptyProgress();
  if (!isObj(raw)) return out;
  const strMap = (v: unknown): Record<string, string> =>
    isObj(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === 'string') as [string, string][]) : {};
  const numMap = (v: unknown, lo: number, hi: number): Record<string, number> =>
    isObj(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === 'number' && Number.isFinite(x)).map(([k, x]) => [k, Math.min(hi, Math.max(lo, x as number))])) : {};
  out.ladders = strMap(raw.ladders);
  out.swaps = strMap(raw.swaps);
  out.timeTargets = numMap(raw.timeTargets, 5, 600);
  out.offsets = numMap(raw.offsets, -2, 2);
  if (isObj(raw.counters)) {
    for (const [k, v] of Object.entries(raw.counters)) if (isObj(v)) out.counters[k] = { top: num(v.top, 0, 0, 99), miss: num(v.miss, 0, 0, 99) };
  }
  return out;
}

function sanitizeSet(raw: unknown): LoggedSet | null {
  if (!isObj(raw)) return null;
  const s: LoggedSet = {};
  if (typeof raw.reps === 'number' && Number.isFinite(raw.reps)) s.reps = Math.max(0, raw.reps);
  if (typeof raw.seconds === 'number' && Number.isFinite(raw.seconds)) s.seconds = Math.max(0, raw.seconds);
  if (raw.skipped === true) s.skipped = true;
  return s;
}

function sanitizeExercise(raw: unknown): LoggedExercise | null {
  if (!isObj(raw) || typeof raw.exerciseId !== 'string') return null;
  return {
    exerciseId: raw.exerciseId, name: str(raw.name, raw.exerciseId), anchor: bool(raw.anchor, false),
    type: raw.type === 'time' ? 'time' : 'reps', targetMin: num(raw.targetMin, 0), targetMax: num(raw.targetMax, 0), targetSec: num(raw.targetSec, 0),
    usesWeight: bool(raw.usesWeight, false), weightKg: numOrNull(raw.weightKg), capped: bool(raw.capped, false),
    plannedSets: num(raw.plannedSets, 0, 0, 20),
    sets: Array.isArray(raw.sets) ? raw.sets.map(sanitizeSet).filter((s): s is LoggedSet => s !== null) : [],
    rating: rating(raw.rating),
  };
}

export function sanitizeLog(raw: unknown): SessionLog | null {
  if (!isObj(raw) || typeof raw.id !== 'string' || typeof raw.date !== 'string' || !DAY_RE.test(raw.date)) return null;
  const kind = raw.kind === 'bike' || raw.kind === 'recovery' ? raw.kind : 'strength';
  const startedAt = num(raw.startedAt, 0);
  return {
    id: raw.id, date: raw.date, startedAt, endedAt: num(raw.endedAt, startedAt), durationSec: num(raw.durationSec, 0, 0),
    templateId: str(raw.templateId), name: str(raw.name, 'Session'), kind, lengthMin: raw.lengthMin === 5 ? 5 : 10,
    week: Math.round(num(raw.week, 1, 1)), blockIndex: Math.round(num(raw.blockIndex, 0, 0)), isDeload: bool(raw.isDeload, false),
    weightKg: numOrNull(raw.weightKg), weightOverridden: bool(raw.weightOverridden, false), completed: bool(raw.completed, false),
    unitsDone: num(raw.unitsDone, 0, 0), unitsTotal: num(raw.unitsTotal, 0, 0), unitLabel: str(raw.unitLabel, 'sets'), bonus: bool(raw.bonus, false),
    rating: rating(raw.rating),
    ...(isObj(raw.equipment) ? { equipment: sanitizeEquipment(raw.equipment) } : {}),
    exercises: Array.isArray(raw.exercises) ? raw.exercises.map(sanitizeExercise).filter((e): e is LoggedExercise => e !== null) : [],
  };
}

function sanitizeUi(raw: unknown): UiState {
  const d = defaultUi();
  if (!isObj(raw)) return d;
  return {
    welcomeDismissed: bool(raw.welcomeDismissed, false), safetyDismissed: bool(raw.safetyDismissed, false), sprintAck: bool(raw.sprintAck, false),
    wakeTipShown: bool(raw.wakeTipShown, false), cuesOpen: bool(raw.cuesOpen, false),
    installHintDismissedAt: numOrNull(raw.installHintDismissedAt), lastBackupAt: numOrNull(raw.lastBackupAt),
    backupNudgeDismissedAt: numOrNull(raw.backupNudgeDismissedAt), progressionDismissedAt: numOrNull(raw.progressionDismissedAt),
  };
}

/** Coerce anything into a valid AppData (current schema). Never throws. */
export function sanitizeData(raw: unknown): AppData {
  if (!isObj(raw)) return defaultData();
  const sessions = Array.isArray(raw.sessions) ? raw.sessions.map(sanitizeLog).filter((s): s is SessionLog => s !== null) : [];
  const seen = new Set<string>();
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: sanitizeSettings(raw.settings),
    progress: sanitizeProgress(raw.progress),
    sessions: sessions.filter((s) => (seen.has(s.id) ? false : (seen.add(s.id), true))),
    ui: sanitizeUi(raw.ui),
  };
}

// ---------------- migrations ----------------
/** MIGRATIONS[n] upgrades a payload from schema n to n + 1. Add one whenever SCHEMA_VERSION is bumped. */
export const MIGRATIONS: Record<number, (d: Obj) => Obj> = {
  // v1 -> v2: equipment settings (both on) and per-session equipment snapshots (absent = everything available).
  1: (d) => ({ ...d, schemaVersion: 2, settings: { ...(isObj(d.settings) ? d.settings : {}), equipment: { dumbbells: true, bike: true } } }),
};

export type MigrateResult = { ok: true; data: Obj } | { ok: false; reason: 'newer' | 'invalid' };
export function migrate(raw: unknown, target = SCHEMA_VERSION, migrations = MIGRATIONS): MigrateResult {
  if (!isObj(raw)) return { ok: false, reason: 'invalid' };
  let v = raw.schemaVersion;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) return { ok: false, reason: 'invalid' };
  if (v > target) return { ok: false, reason: 'newer' };
  let data: Obj = raw;
  while (v < target) {
    const step = migrations[v];
    if (!step) return { ok: false, reason: 'invalid' };
    data = step(data);
    v++;
  }
  return { ok: true, data };
}

// ---------------- localStorage ----------------
export interface LoadResult { data: AppData; firstRun: boolean; storageOk: boolean }

export function storageAvailable(): boolean {
  try {
    const k = '__cadence_probe__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

export function loadData(): LoadResult {
  const storageOk = storageAvailable();
  if (!storageOk) return { data: defaultData(), firstRun: true, storageOk };
  let text: string | null = null;
  try { text = localStorage.getItem(STORAGE_KEY); } catch { /* ignore */ }
  if (text === null) return { data: defaultData(), firstRun: true, storageOk };
  try {
    const m = migrate(JSON.parse(text));
    if (!m.ok) return { data: defaultData(), firstRun: true, storageOk };
    return { data: sanitizeData(m.data), firstRun: false, storageOk };
  } catch {
    return { data: defaultData(), firstRun: true, storageOk };
  }
}

export function saveData(data: AppData): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function loadActive<T>(validate: (raw: unknown) => T | null): T | null {
  try {
    const t = localStorage.getItem(ACTIVE_KEY);
    return t ? validate(JSON.parse(t)) : null;
  } catch {
    return null;
  }
}
export function saveActive(value: unknown | null): void {
  try {
    if (value === null) localStorage.removeItem(ACTIVE_KEY);
    else localStorage.setItem(ACTIVE_KEY, JSON.stringify(value));
  } catch { /* ignore */ }
}
export function clearAll(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(ACTIVE_KEY);
  } catch { /* ignore */ }
}

// ---------------- backup export / import ----------------
export interface Backup {
  app: 'cadence';
  schemaVersion: number;
  exportedAt: string;
  settings: Settings;
  progress: ProgressState;
  history: SessionLog[];
  ui: UiState;
}

export function buildBackup(data: AppData, now = new Date()): Backup {
  return { app: 'cadence', schemaVersion: SCHEMA_VERSION, exportedAt: now.toISOString(), settings: data.settings, progress: data.progress, history: data.sessions, ui: data.ui };
}
export function backupFilename(now = new Date()): string {
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `cadence-backup-${now.getFullYear()}-${m}-${d}.json`;
}

export interface BackupSummary { exportedAt: string | null; sessions: number; weightKg: number; sessionLengthMin: number; daysPerWeek: number }
export type ParseResult = { ok: true; data: AppData; summary: BackupSummary } | { ok: false; reason: 'invalid' | 'newer' };

export function parseBackup(text: string): ParseResult {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { ok: false, reason: 'invalid' }; }
  if (!isObj(raw) || raw.app !== 'cadence') return { ok: false, reason: 'invalid' };
  const m = migrate(raw);
  if (!m.ok) return m;
  const o = m.data;
  const data = sanitizeData({ settings: o.settings, progress: o.progress, sessions: o.history, ui: o.ui });
  return {
    ok: true,
    data,
    summary: {
      exportedAt: typeof o.exportedAt === 'string' ? o.exportedAt : null,
      sessions: data.sessions.filter((s) => !s.bonus).length,
      weightKg: data.settings.currentWeightKg,
      sessionLengthMin: data.settings.sessionLengthMin,
      daysPerWeek: data.settings.daysPerWeek,
    },
  };
}
