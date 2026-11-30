'use client';

import { History as HistoryIcon, LayoutGrid, LockKeyhole, Settings as SettingsIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { readWealth, StaleDataError, writeWealth } from '../lib/storage';
import { updateThemeColor } from '../lib/theme';
import type { WealthData } from '../lib/wealth';
import { BalanceEditor } from './balance-editor';
import { History } from './history';
import { Overview } from './overview';
import { Settings, type InstallPrompt } from './settings';

type Screen = 'overview' | 'history' | 'settings';
type StoredWealth = Awaited<ReturnType<typeof readWealth>>;

function getScreen(): Screen {
  if (window.location.hash === '#history') return 'history';
  if (window.location.hash === '#settings') return 'settings';
  return 'overview';
}

export function WealthApp() {
  const [screen, setScreen] = useState<Screen>('overview');
  const [stored, setStored] = useState<StoredWealth | null>(null);
  const [editor, setEditor] = useState<StoredWealth | null>(null);
  const [storageError, setStorageError] = useState(false);
  const [notice, setNotice] = useState('');
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  const loadGeneration = useRef(0);
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
    updateThemeColor();
    systemTheme.addEventListener('change', updateThemeColor);
    return () => systemTheme.removeEventListener('change', updateThemeColor);
  }, []);

  async function load() {
    const generation = ++loadGeneration.current;
    try {
      const value = await readWealth();
      if (generation !== loadGeneration.current) return;
      setStored(value);
      setStorageError(false);
    } catch {
      if (generation === loadGeneration.current) setStorageError(true);
    }
  }

  useEffect(() => {
    function onHashChange() {
      setScreen(getScreen());
      setEditor(null);
      setNotice('');
      window.scrollTo(0, 0);
      main.current?.focus({ preventScroll: true });
    }
    function onInstallPrompt(event: Event) {
      event.preventDefault();
      setInstallPrompt(event as InstallPrompt);
    }
    function onInstalled() { setInstallPrompt(null); }
    setScreen(getScreen());
    void load();
    if ('BroadcastChannel' in window) {
      channel.current = new BroadcastChannel('stillworth-updated');
      channel.current.onmessage = () => void load();
    }
    window.addEventListener('focus', load);
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
    return () => {
      loadGeneration.current++;
      channel.current?.close();
      channel.current = null;
      window.removeEventListener('focus', load);
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function persist(data: WealthData, expectedRevision: string) {
    try {
      const value = await writeWealth(data, expectedRevision);
      loadGeneration.current++;
      setStored(value);
      channel.current?.postMessage('updated');
    } catch (cause) {
      if (cause instanceof StaleDataError) void load();
      throw cause;
    }
  }

  function goToOverview() {
    window.location.hash = 'overview';
    setEditor(null);
  }

  function closeEditor() {
    setEditor(null);
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }

  return (
    <div className="site-shell">
      <a className="skip-link" href="#main-content" onClick={(event) => { event.preventDefault(); main.current?.focus(); }}>Skip to content</a>
      <header className="site-header">
        <div className="header-inner">
          <a href="#overview" className="brand" onClick={() => setEditor(null)} aria-label="Stillworth home">
            <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
            <span>Stillworth<span className="brand-period">.</span></span>
          </a>
          <nav className="main-nav" aria-label="Main navigation">
            <a href="#overview" aria-current={screen === 'overview' ? 'page' : undefined} onClick={() => setEditor(null)}><LayoutGrid size={17} aria-hidden="true" /> Overview</a>
            <a href="#history" aria-current={screen === 'history' ? 'page' : undefined}><HistoryIcon size={18} aria-hidden="true" /> History</a>
          </nav>
          <a href="#settings" className="settings-link" aria-current={screen === 'settings' ? 'page' : undefined} aria-label="Settings"><SettingsIcon size={19} aria-hidden="true" /><span>Settings</span></a>
        </div>
      </header>

      <main id="main-content" className="main-content" tabIndex={-1} ref={main}>
        {notice && !editor && <p className="form-success dashboard-notice" role="status">{notice}</p>}
        {storageError ? (
          <section className="card storage-status" role="alert">
            <h1>Storage unavailable</h1><p>Stillworth couldn’t read the data on this device. Check that site storage is enabled in your browser.</p>
            <button type="button" className="button secondary" onClick={() => void load()}>Try again</button>
          </section>
        ) : !stored ? (
          <div className="page-heading"><div><h1>Overview</h1><p role="status">Opening your local tracker…</p></div></div>
        ) : editor ? <BalanceEditor data={editor.data} onCancel={closeEditor} onSave={async (data) => {
          await persist(data, editor.revision);
          setNotice('Balances saved. A snapshot was added to History.');
          closeEditor();
        }} /> : screen === 'history' ? <History snapshots={stored.data.snapshots} onOverview={goToOverview} />
          : screen === 'settings' ? <Settings data={stored.data} revision={stored.revision} onRestore={persist} installPrompt={installPrompt} onInstalled={() => setInstallPrompt(null)} />
          : <Overview data={stored.data} onUpdate={() => { setEditor(stored); setNotice(''); }} />}
      </main>

      <footer className="site-footer">
        <div><LockKeyhole size={15} aria-hidden="true" /> Stored on this device</div>
        <a href="#settings">Backup and restore</a>
      </footer>
    </div>
  );
}
