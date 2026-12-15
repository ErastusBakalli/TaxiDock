import { Download, HardDrive } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { inspectPacks, installPack, packIds, packs, packSize, removeModelPacks, removeOldVersions,
  runtimeBytes, type DownloadProgress, type InstalledPackId, type PackStatus } from '../core/ai/packs';

const sizeLabel = (bytes: number) => (bytes / 1_000_000).toFixed(1) + ' MB';
export const packReady = (status: PackStatus | undefined, id: InstalledPackId) => !!status?.runtime && status.installed[id] === packSize(id);

export function useLocalPacks() {
  const [status, setStatus] = useState<PackStatus>();
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try { setStatus(await inspectPacks()); setError(''); }
    catch { setStatus(undefined); setError('Local model storage is unavailable in this browser. The phrasebook is still available.'); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  return { status, error, refresh };
}

export function LocalModels({ storage, sessionActive }: { storage: ReturnType<typeof useLocalPacks>; sessionActive: boolean }) {
  const [busy, setBusy] = useState<InstalledPackId | 'delete'>();
  const [progress, setProgress] = useState<DownloadProgress>();
  const [message, setMessage] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const { status, refresh } = storage;

  async function download(id: InstalledPackId) {
    if (request.current || !confirmed || busy || sessionActive) return;
    const active = new AbortController();
    request.current = active;
    setBusy(id);
    setProgress(undefined);
    setMessage('');
    try {
      await installPack(id, active.signal, (next) => { if (!active.signal.aborted) setProgress(next); });
      setMessage('Pack installed for offline use.');
    } catch (error) {
      setMessage(active.signal.aborted ? 'Download cancelled. Completed files were kept for resuming.' :
        error instanceof Error ? error.message : 'The model could not be downloaded.');
    } finally {
      request.current = null;
      setBusy(undefined);
      await refresh();
    }
  }
  async function remove(id?: InstalledPackId) {
    if (busy || sessionActive) return;
    setBusy('delete');
    setMessage('');
    try {
      if (id) await removeModelPacks(id);
      else await removeOldVersions();
      setMessage('Model files removed from this device.');
    } catch { setMessage('Model files could not be deleted from browser storage.'); }
    finally { setBusy(undefined); await refresh(); }
  }

  return <section className="panel spaced">
    <h2 className="inline-wrap"><HardDrive size={19} /> Local AI packs</h2>
    <p>Optional experimental models for Albanian and English. Speech and translations stay on this device.</p>
    {storage.error && <p className="notice" role="status">{storage.error}</p>}
    {status && <>
      <label className="check-label"><input type="checkbox" checked={confirmed} disabled={!!busy || sessionActive}
        onChange={(event) => setConfirmed(event.target.checked)} /> I’ve checked my connection and can download large files</label>
      <div className="model-list">
        {packIds.map((id) => {
          const ready = packReady(status, id);
          const installed = status.installed[id];
          return <article className="model-row spaced" key={id}>
            <div><h3>{packs[id].title}</h3><p>{sizeLabel(packSize(id))} · Version <code>{packs[id].revision.slice(0, 8)}</code></p></div>
            <div className="inline-wrap wrap">
              {ready ? <span className="chip positive">Installed</span> : <button className="button secondary" disabled={!!busy || sessionActive || !confirmed}
                onClick={() => void download(id)}><Download size={16} /> {installed ? 'Resume download' : 'Download pack'}</button>}
              {status.retained[id] && <button className="button secondary" disabled={!!busy || sessionActive}
                onClick={() => void remove(id)}>Delete {id} pack</button>}
              {busy === id && <button className="button secondary" onClick={() => request.current?.abort()}>Cancel download</button>}
            </div>
            {busy === id && <div className="stack model-progress"><progress aria-label={'Downloading ' + id + ' pack'} value={progress?.received} max={progress?.total} />
              <small>{progress ? sizeLabel(progress.received) + ' of ' + sizeLabel(progress.total) : 'Preparing download…'}</small></div>}
          </article>;
        })}
      </div>
      <p className="quiet">Shared runtime {sizeLabel(runtimeBytes)} · {status.runtime ? 'Installed' : 'Downloaded with the first pack'}</p>
      {status.estimate?.usage !== undefined && status.estimate.quota !== undefined &&
        <small>Browser origin storage {sizeLabel(status.estimate.usage)} used of approximately {sizeLabel(status.estimate.quota)}.</small>}
      {status.olderVersions > 0 && <button className="button secondary" disabled={!!busy || sessionActive} onClick={() => void remove()}>
        Delete {status.olderVersions} older pack {status.olderVersions === 1 ? 'version' : 'versions'}</button>}
    </>}
    {message && <p className="notice" role="status">{message}</p>}
  </section>;
}
