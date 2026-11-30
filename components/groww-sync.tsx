import { Link2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { activeAccounts, formatMoney, isRecord, makeSnapshot, totalPaise, type Account, type WealthData } from '../lib/wealth';

const rows = [
  { key: 'cashPaise', type: 'brokerCash', name: 'Groww cash', label: 'Clear cash' },
  { key: 'holdingsPaise', type: 'demat', name: 'Groww holdings', label: 'Demat holdings' },
] as const;

type BalanceKey = (typeof rows)[number]['key'];
type Preview = {
  balances: Record<BalanceKey, number>;
  destinations: Record<BalanceKey, string>;
  fetchedAt: string;
  revision: string;
};

const newAccount = 'new';

function defaultDestination(accounts: Account[], { type, name }: (typeof rows)[number]) {
  const choices = accounts.filter((account) => account.type === type);
  const named = choices.filter((account) => account.name.toLowerCase() === name.toLowerCase());
  if (named.length === 1) return named[0].id;
  const matches = choices.filter((account) => /\bgroww\b/i.test(account.name));
  if (matches.length === 1) return matches[0].id;
  return choices.length === 0 ? newAccount : '';
}

export function GrowwSync({ data, revision, onSave }: {
  data: WealthData;
  revision: string;
  onSave: (data: WealthData, expectedRevision: string) => Promise<void>;
}) {
  const [available, setAvailable] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<'fetch' | 'save' | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (window.location.origin !== 'http://localhost:3000') return;
    const controller = new AbortController();
    void fetch('/api/groww', { cache: 'no-store', signal: controller.signal })
      .then((response) => setAvailable(response.status === 204))
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  async function fetchBalances(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const token = String(new FormData(form).get('token') ?? '').trim();
    if (!token) return;
    form.reset();
    setBusy('fetch');
    setError('');
    setNotice('');
    setPreview(null);
    try {
      const response = await fetch('/api/groww', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
        cache: 'no-store',
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok || !isRecord(result)) {
        throw new Error(isRecord(result) && typeof result.error === 'string'
          ? result.error
          : 'Could not fetch balances. Check that the local connector is running.');
      }
      const { cashPaise, holdingsPaise } = result;
      if (typeof cashPaise !== 'number' || !Number.isSafeInteger(cashPaise) || cashPaise < 0 ||
        typeof holdingsPaise !== 'number' || !Number.isSafeInteger(holdingsPaise) || holdingsPaise < 0) {
        throw new Error('The connector returned an invalid balance.');
      }
      setPreview({
        balances: { cashPaise, holdingsPaise },
        destinations: {
          cashPaise: defaultDestination(data.accounts, rows[0]),
          holdingsPaise: defaultDestination(data.accounts, rows[1]),
        },
        fetchedAt: new Date().toISOString(),
        revision,
      });
    } catch (cause) {
      setError(cause instanceof TypeError
        ? 'Could not reach the local connector. Check that it is running.'
        : cause instanceof Error ? cause.message : 'Could not fetch Groww balances.');
    } finally {
      setBusy(null);
    }
  }

  async function saveBalances(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!preview || busy || rows.some(({ key }) => !preview.destinations[key])) return;
    setError('');
    if (preview.revision !== revision) {
      setPreview(null);
      setError('Your saved accounts changed while you were reviewing. Fetch balances again.');
      return;
    }
    const accounts = [...data.accounts];
    for (const { key, type, name } of rows) {
      const destination = preview.destinations[key];
      const balance = { paise: preview.balances[key], verifiedAt: preview.fetchedAt, archived: false };
      if (destination === newAccount) {
        accounts.push({ id: crypto.randomUUID(), type, name, ...balance });
      } else {
        const index = accounts.findIndex((account) => account.id === destination && account.type === type);
        if (index === -1) return setError('Choose a saved account for each balance.');
        accounts[index] = { ...accounts[index], ...balance };
      }
    }
    if (!Number.isSafeInteger(totalPaise(activeAccounts(accounts)))) {
      setError('The combined balance is too large to save.');
      return;
    }
    setBusy('save');
    try {
      const snapshot = makeSnapshot(accounts, new Date().toISOString());
      await onSave({ accounts, snapshots: [...data.snapshots, snapshot] }, preview.revision);
      setPreview(null);
      setNotice('Groww balances saved. A snapshot was added to History.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save Groww balances.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="card settings-card" aria-labelledby="groww-title">
      <div className="settings-heading"><span className="empty-icon"><Link2 size={22} aria-hidden="true" /></span><h2 id="groww-title">Connect Groww</h2></div>
      <p>Fetch your clear cash and the market value of your demat holdings. Groww API access with Live Data is required.</p>
      <p><a className="inline-link" href="https://groww.in/trade-api/docs/curl" target="_blank" rel="noreferrer">Generate a Groww access token</a></p>
      {available ? (
        <>
          <form method="post" onSubmit={fetchBalances}>
            <label className="field"><span>Groww access token</span><input name="token" type="password" autoComplete="off"
              autoCapitalize="none" spellCheck={false} maxLength={4000} required disabled={busy !== null} /></label>
            <button className="button primary" disabled={busy !== null}>{busy === 'fetch' ? 'Fetching balances…' : 'Fetch balances'}</button>
          </form>
          {preview && (
            <form className="restore-preview" aria-labelledby="groww-preview-title" onSubmit={saveBalances}>
              <h3 id="groww-preview-title">Review Groww balances</h3>
              {rows.map(({ key, type, name, label }) => (
                <label key={key} className="field">
                  <span>{label} · {formatMoney(preview.balances[key])}</span>
                  <select required disabled={busy !== null} value={preview.destinations[key]} onChange={(event) => {
                    const destination = event.target.value;
                    setPreview({ ...preview, destinations: { ...preview.destinations, [key]: destination } });
                  }}>
                    <option value="">Choose an account</option>
                    {data.accounts.filter((account) => account.type === type).map(({ id, name, archived }) => (
                      <option key={id} value={id}>{name}{archived ? ' (reactivate)' : ''}</option>
                    ))}
                    <option value={newAccount}>Add {name}</option>
                  </select>
                </label>
              ))}
              <div className="restore-actions">
                <button type="button" className="button secondary" disabled={busy !== null} onClick={() => { setPreview(null); setError(''); }}>Cancel</button>
                <button className="button primary" disabled={busy !== null}>{busy === 'save' ? 'Saving…' : 'Save Groww balances'}</button>
              </div>
            </form>
          )}
        </>
      ) : <p>On your computer, stop the dev server and run <code>npm run connect</code>. Then open <a className="inline-link" href="http://localhost:3000/#settings">Settings on localhost</a>.</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}
    </section>
  );
}
