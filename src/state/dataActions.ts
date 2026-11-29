import { backupFilename, buildBackup, type AppData } from './storage';

export type ExportResult = 'shared' | 'downloaded' | 'cancelled';

/** Share sheet where files can be shared (iOS), otherwise a download. Cancelling is not an error. */
export async function exportBackupFile(data: AppData, now = new Date()): Promise<ExportResult> {
  const json = JSON.stringify(buildBackup(data, now), null, 2);
  const name = backupFilename(now);
  try {
    const file = new File([json], name, { type: 'application/json' });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Cadence backup' });
        return 'shared';
      } catch (e) {
        if ((e as DOMException)?.name === 'AbortError') return 'cancelled';
        // fall through to download
      }
    }
  } catch { /* File constructor unavailable: fall through */ }
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}
