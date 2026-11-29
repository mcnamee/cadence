import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { formatShort, dayKey } from '../engine/dates';
import { formatKg } from '../engine/weights';
import { Alert, ActionSheet, Button, Sheet } from '../components/ui';
import { exportBackupFile } from '../state/dataActions';
import { parseBackup, type ParseResult } from '../state/storage';
import { useStore } from '../state/store';

interface DataApi {
  exportNow: () => Promise<boolean>;
  chooseImport: () => void;
  askReset: () => void;
}
const Ctx = createContext<DataApi | null>(null);
export const useData = (): DataApi => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useData outside DataFlows');
  return c;
};

/** Export, import (with preview) and reset flows, shared by Today and Settings. */
export function DataFlows({ children, onReset }: { children: ReactNode; onReset: () => void }) {
  const store = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<Extract<ParseResult, { ok: true }> | null>(null);
  const [error, setError] = useState<'invalid' | 'newer' | null>(null);
  const [resetOpen, setResetOpen] = useState(false);

  const exportNow = useCallback(async () => {
    const r = await exportBackupFile(store.data);
    if (r === 'cancelled') return false;
    store.setUi({ lastBackupAt: Date.now() });
    store.toast('Backup ready.');
    return true;
  }, [store]);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    let text: string;
    try { text = await f.text(); } catch { setError('invalid'); return; }
    const r = parseBackup(text);
    if (r.ok) setParsed(r);
    else setError(r.reason);
  };

  const api = useMemo<DataApi>(() => ({ exportNow, chooseImport: () => fileRef.current?.click(), askReset: () => setResetOpen(true) }), [exportNow]);
  const s = parsed?.summary;
  const when = s?.exportedAt ? formatShort(dayKey(new Date(s.exportedAt))) : null;

  return (
    <Ctx.Provider value={api}>
      {children}
      <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" aria-label="Choose backup file" data-testid="import-input" onChange={onFile} />
      <Sheet open={!!parsed} onClose={() => setParsed(null)} title="Restore this backup?">
        <div className="pb-2 text-center">
          <p className="text-subhead text-label-2">{when ? `From ${when} · ` : ''}{s?.sessions} session{s?.sessions === 1 ? '' : 's'}</p>
          <p className="text-subhead text-label-2">{s ? `${formatKg(s.weightKg)} kg · ${s.sessionLengthMin} min · ${s.daysPerWeek} days` : ''}</p>
          <p className="mt-2 text-footnote text-label-2">This replaces everything on this device.</p>
          <Button className="mt-4" onClick={() => { if (parsed) { store.replaceAll(parsed.data); store.toast('Backup restored.'); onReset(); } setParsed(null); }}>Restore backup</Button>
          <Button variant="plain" className="mx-auto mt-1 flex" onClick={() => setParsed(null)}>Cancel</Button>
        </div>
      </Sheet>
      <Alert
        open={!!error} onClose={() => setError(null)}
        title={error === 'newer' ? 'Newer backup' : 'Can’t read that file'}
        message={error === 'newer' ? 'This backup is from a newer version of Cadence. Update the app and try again.' : 'This doesn’t look like a Cadence backup.'}
        buttons={[{ label: 'OK', style: 'bold', onPress: () => setError(null) }]}
      />
      <ActionSheet
        open={resetOpen} onClose={() => setResetOpen(false)}
        message="This deletes your settings and workout history from this device. It can't be undone."
        actions={[
          { label: 'Export backup first', onPress: () => { setResetOpen(false); void exportNow().then(() => setResetOpen(true)); } },
          { label: 'Reset all data', destructive: true, onPress: () => { setResetOpen(false); store.resetAll(); store.toast('All clear. Fresh start.'); onReset(); } },
        ]}
      />
    </Ctx.Provider>
  );
}
