import { Download, HardDrive, LockKeyhole, Moon, Smartphone, Upload } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { decryptBackup, encryptBackup, type BackupPreview } from '../lib/backup';
import { currentTheme, setTheme, type Theme } from '../lib/theme';
import { activeAccounts, formatDate, formatMoney, totalPaise, type WealthData } from '../lib/wealth';
import { GrowwSync } from './groww-sync';

export interface InstallPrompt extends Event {
  prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function Settings({ data, revision, installPrompt, onInstalled, onRestore }: {
  data: WealthData;
  revision: string;
  installPrompt: InstallPrompt | null;
  onInstalled: () => void;
  onRestore: (next: WealthData, expectedRevision: string) => Promise<void>;
}) {
  const [exportPhrase, setExportPhrase] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [restorePhrase, setRestorePhrase] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<(BackupPreview & { revision: string }) | null>(null);
  const [message, setMessage] = useState('');
  const [exportError, setExportError] = useState('');
  const [restoreError, setRestoreError] = useState('');
  const [busy, setBusy] = useState<'export' | 'preview' | 'restore' | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [appearance, setAppearance] = useState<Theme>('system');
  const hasExisting = data.accounts.length > 0 || data.snapshots.length > 0;

  useEffect(() => setAppearance(currentTheme()), []);

  async function downloadBackup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setMessage('');
    setExportError('');
    if (exportPhrase.trim().length < 12) {
      setExportError('Use a passphrase with at least 12 characters.');
      return;
    }
    if (exportPhrase !== confirmation) {
      setExportError('The passphrases must match.');
      return;
    }
    setBusy('export');
    try {
      const payload = await encryptBackup(data, exportPhrase);
      const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
      const link = document.createElement('a');
      const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
      link.href = url;
      link.download = `stillworth-${date}.wealthbackup`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setExportPhrase('');
      setConfirmation('');
      setMessage('Encrypted backup prepared. Check your downloads.');
    } catch (cause) {
      setExportError(cause instanceof Error ? cause.message : 'Could not create the backup.');
    } finally {
      setBusy(null);
    }
  }

  async function previewBackup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !file) return;
    setMessage('');
    setRestoreError('');
    setPreview(null);
    setBusy('preview');
    try {
      const unlocked = await decryptBackup(file, restorePhrase);
      setPreview({ ...unlocked, revision });
      setRestorePhrase('');
    } catch (cause) {
      setRestoreError(cause instanceof Error ? cause.message : 'Could not open the backup.');
    } finally {
      setBusy(null);
    }
  }

  async function restore() {
    if (!preview || busy) return;
    setRestoreError('');
    setBusy('restore');
    try {
      await onRestore(preview.data, preview.revision);
      setPreview(null);
      setFile(null);
      setFileKey((current) => current + 1);
      setMessage('Backup restored. Your accounts and history are ready.');
    } catch (cause) {
      setRestoreError(cause instanceof Error ? cause.message : 'Could not restore the backup.');
      setPreview(null);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="page-heading"><div><h1>Settings</h1></div></div>
      {message && <p className="form-success" role="status">{message}</p>}
      <div className="settings-grid">
        <GrowwSync data={data} revision={revision} onSave={onRestore} />

        <section className="card settings-card" aria-labelledby="appearance-title">
          <div className="settings-heading"><span className="empty-icon"><Moon size={22} aria-hidden="true" /></span><h2 id="appearance-title">Appearance</h2></div>
          <label className="field theme-field">
            <span>Theme</span>
            <select value={appearance} onChange={(event) => {
              const preference = event.target.value as Theme;
              setTheme(preference);
              setAppearance(preference);
            }}>
              <option value="system">Use device setting</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
        </section>

        <section className="card settings-card" aria-labelledby="export-title">
          <div className="settings-heading"><span className="empty-icon"><Download size={22} aria-hidden="true" /></span><h2 id="export-title">Export a backup</h2></div>
          <p>Save an encrypted file with all accounts and snapshots. Keep the passphrase somewhere you can find it again.</p>
          <form onSubmit={downloadBackup}>
            <label className="field"><span>New backup passphrase</span><input type="password" autoComplete="new-password" minLength={12} maxLength={256} required value={exportPhrase} onChange={(event) => setExportPhrase(event.target.value)} placeholder="At least 12 characters" disabled={busy !== null} /></label>
            <label className="field"><span>Confirm passphrase</span><input type="password" autoComplete="new-password" minLength={12} maxLength={256} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} disabled={busy !== null} /></label>
            {exportError && <p className="form-error" role="alert">{exportError}</p>}
            <button className="button primary" disabled={busy !== null}><LockKeyhole size={17} aria-hidden="true" />{busy === 'export' ? 'Encrypting…' : 'Download encrypted backup'}</button>
          </form>
        </section>

        <section className="card settings-card" aria-labelledby="restore-title">
          <div className="settings-heading"><span className="empty-icon"><Upload size={22} aria-hidden="true" /></span><h2 id="restore-title">Restore a backup</h2></div>
          <p>Unlock a backup to preview the accounts and snapshots before restoring.</p>
          <form onSubmit={previewBackup}>
            <label className="field"><span>Backup file</span><input key={fileKey} className="file-input" type="file" required disabled={busy !== null}
              onChange={(event) => { setFile(event.target.files?.[0] ?? null); setPreview(null); setRestoreError(''); }} /></label>
            <label className="field"><span>Backup passphrase</span><input type="password" autoComplete="off" maxLength={256} required disabled={busy !== null} value={restorePhrase}
              onChange={(event) => { setRestorePhrase(event.target.value); setPreview(null); setRestoreError(''); }} /></label>
            <button className="button secondary" disabled={busy !== null}>{busy === 'preview' ? 'Unlocking…' : 'Preview backup'}</button>
          </form>
          {restoreError && <p className="form-error" role="alert">{restoreError}</p>}
          {preview && (
            <section className="restore-preview" aria-labelledby="preview-title" aria-live="polite">
              <h3 id="preview-title">Backup preview</h3>
              <p>Created <time dateTime={preview.createdAt}>{formatDate(preview.createdAt, true)}</time></p>
              <dl>
                <div><dt>Active accounts</dt><dd>{activeAccounts(preview.data.accounts).length}</dd></div>
                <div><dt>Archived accounts</dt><dd>{preview.data.accounts.filter(({ archived }) => archived).length}</dd></div>
                <div><dt>Snapshots</dt><dd>{preview.data.snapshots.length}</dd></div>
                <div><dt>Total tracked wealth</dt><dd>{formatMoney(totalPaise(activeAccounts(preview.data.accounts)))}</dd></div>
              </dl>
              {hasExisting && <p className="replace-note">Restoring replaces the accounts and history currently on this device.</p>}
              <div className="restore-actions">
                <button type="button" className="button secondary" disabled={busy !== null} onClick={() => setPreview(null)}>Cancel</button>
                <button type="button" className={`button ${hasExisting ? 'danger' : 'primary'}`} disabled={busy !== null} onClick={restore}>
                  {busy === 'restore' ? 'Restoring…' : hasExisting ? 'Replace with backup' : 'Restore backup'}
                </button>
              </div>
            </section>
          )}
        </section>
      </div>

      <section className="card settings-card device-card" aria-labelledby="device-title">
        <div className="settings-heading"><span className="empty-icon"><HardDrive size={22} aria-hidden="true" /></span><h2 id="device-title">On this device</h2></div>
        <p>Data stays in this browser’s storage. Download a backup before clearing site data, switching browsers or changing phones.</p>
        {installPrompt ? (
          <button className="button secondary" onClick={() => void installPrompt.prompt().finally(onInstalled)}><Smartphone size={17} aria-hidden="true" /> Install Stillworth</button>
        ) : <p>On Android, open Stillworth in Chrome and select <strong>Install app</strong> or <strong>Add to Home screen</strong> from the browser menu.</p>}
      </section>
    </>
  );
}
