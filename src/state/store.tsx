import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { dayKey } from '../engine/dates';
import type { SessionLog } from '../engine/log';
import { applySessionToProgress, type ProgressChange } from '../engine/progression';
import type { ProgressState } from '../engine/session';
import type { DaysPerWeek, Settings } from '../engine/types';
import { buildLog, endEarly, unitsOf, validatePlayerState, type PlayerState } from '../player/machine';
import { Toast } from '../components/ui';
import {
  clearAll, defaultData, loadActive, loadData, saveActive, saveData, sanitizeSettings, type AppData, type UiState,
} from './storage';

export interface Store {
  data: AppData;
  settings: Settings;
  progress: ProgressState;
  sessions: SessionLog[];
  ui: UiState;
  firstRun: boolean;
  storageOk: boolean;
  now: number;
  today: string;
  active: PlayerState | null;
  setActive: (s: PlayerState | null | ((p: PlayerState | null) => PlayerState | null)) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  setUi: (patch: Partial<UiState>) => void;
  saveSession: (log: SessionLog) => ProgressChange[];
  replaceAll: (data: AppData) => void;
  resetAll: () => void;
  toast: (text: string, action?: { label: string; onPress: () => void }) => void;
}

const Ctx = createContext<Store | null>(null);
export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}

interface Boot { data: AppData; firstRun: boolean; storageOk: boolean; active: PlayerState | null; dirty: boolean }

function boot(): Boot {
  const loaded = loadData();
  let data = loaded.data;
  let active = loadActive(validatePlayerState);
  let dirty = false;
  const today = dayKey(Date.now());
  if (active && active.date !== today) {
    // Interrupted on an earlier day: discard, but keep it as a partial session if any set was logged.
    if (unitsOf(active).done >= 1 && !active.finished) {
      const log = buildLog(endEarly(active, active.startedAt), null);
      if (!data.sessions.some((s) => s.id === log.id)) data = { ...data, sessions: [...data.sessions, log] };
      dirty = true;
    }
    active = null;
  }
  return { data, firstRun: loaded.firstRun && !dirty, storageOk: loaded.storageOk, active, dirty };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const initial = useRef<Boot | null>(null);
  if (!initial.current) initial.current = boot();
  const b = initial.current;
  const [data, setData] = useState<AppData>(b.data);
  const [firstRun, setFirstRun] = useState(b.firstRun);
  const [active, setActiveState] = useState<PlayerState | null>(b.active);
  const [now, setNow] = useState(() => Date.now());
  const [toastText, setToastText] = useState<{ text: string; action?: { label: string; onPress: () => void } } | null>(null);
  const dirty = useRef(b.dirty);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    try { void navigator.storage?.persist?.(); } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 30_000);
    const vis = () => { if (document.visibilityState === 'visible') tick(); };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('focus', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', vis); window.removeEventListener('focus', tick); };
  }, []);

  useEffect(() => {
    if (dirty.current && b.storageOk) saveData(data);
  }, [data, b.storageOk]);
  useEffect(() => {
    if (b.storageOk) saveActive(active);
  }, [active, b.storageOk]);

  const commit = useCallback((fn: (d: AppData) => AppData) => {
    dirty.current = true;
    setData(fn);
  }, []);

  const toast = useCallback((text: string, action?: { label: string; onPress: () => void }) => {
    setToastText({ text, action });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastText(null), action ? 6000 : 2500);
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    commit((d) => {
      const merged = { ...d.settings, ...patch };
      if (patch.startWeightKg !== undefined && d.sessions.length === 0 && patch.currentWeightKg === undefined) merged.currentWeightKg = patch.startWeightKg;
      const next = sanitizeSettings(merged);
      return { ...d, settings: { ...next, daysPerWeek: next.daysPerWeek as DaysPerWeek }, ui: { ...d.ui, welcomeDismissed: true } };
    });
  }, [commit]);

  const setUi = useCallback((patch: Partial<UiState>) => commit((d) => ({ ...d, ui: { ...d.ui, ...patch } })), [commit]);

  const changesRef = useRef<ProgressChange[]>([]);
  const saveSession = useCallback((log: SessionLog) => {
    let changes: ProgressChange[] = [];
    commit((d) => {
      if (d.sessions.some((s) => s.id === log.id)) return d;
      const res = applySessionToProgress(d.progress, log);
      changes = res.changes;
      changesRef.current = changes;
      return { ...d, sessions: [...d.sessions, log], progress: res.progress, ui: { ...d.ui, welcomeDismissed: true, progressionDismissedAt: null } };
    });
    setActiveState(null);
    return changes;
  }, [commit]);

  const replaceAll = useCallback((next: AppData) => {
    dirty.current = true;
    setData(next);
    setFirstRun(false);
    setActiveState(null);
  }, []);

  const resetAll = useCallback(() => {
    clearAll();
    dirty.current = false;
    setData(defaultData());
    setFirstRun(true);
    setActiveState(null);
  }, []);

  const setActive = useCallback((s: PlayerState | null | ((p: PlayerState | null) => PlayerState | null)) => setActiveState(s), []);

  const value = useMemo<Store>(
    () => ({
      data, settings: data.settings, progress: data.progress, sessions: data.sessions, ui: data.ui, firstRun, storageOk: b.storageOk,
      now, today: dayKey(now), active, setActive, updateSettings, setUi, saveSession, replaceAll, resetAll, toast,
    }),
    [data, firstRun, b.storageOk, now, active, setActive, updateSettings, setUi, saveSession, replaceAll, resetAll, toast],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <Toast text={toastText?.text ?? null} action={toastText?.action ? { label: toastText.action.label, onPress: () => { toastText.action!.onPress(); setToastText(null); } } : undefined} />
    </Ctx.Provider>
  );
}
