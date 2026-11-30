import { Archive, ChevronDown, Plus, RotateCcw, Save, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { accountTypes, activeAccounts, formatDate, formatMoney, makeSnapshot, parseAmount, toAmountInput, totalPaise, type Account, type AccountType, type WealthData } from '../lib/wealth';

interface Draft {
  id: string;
  name: string;
  type: AccountType;
  amount: string;
  checked: boolean;
  archived: boolean;
  original?: Account;
}

function blankDraft(): Draft {
  return { id: crypto.randomUUID(), name: '', type: 'bank', amount: '', checked: false, archived: false };
}

function initialDrafts(accounts: Account[]): Draft[] {
  if (accounts.length === 0) return [blankDraft()];
  return accounts.map((account) => ({
    id: account.id, name: account.name, type: account.type, amount: toAmountInput(account.paise),
    checked: false, archived: account.archived, original: account,
  }));
}

export function BalanceEditor({ data, onCancel, onSave }: {
  data: WealthData;
  onCancel: () => void;
  onSave: (data: WealthData) => Promise<void>;
}) {
  const [drafts, setDrafts] = useState(() => initialDrafts(data.accounts));
  const [review, setReview] = useState<Account[] | null>(null);
  const [validation, setValidation] = useState<Record<string, { name?: string; amount?: string; checked?: string }>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const addedId = useRef('');

  useEffect(() => {
    title.current?.focus();
    window.scrollTo(0, 0);
  }, [review]);

  useEffect(() => {
    if (addedId.current) {
      document.getElementById(`name-${addedId.current}`)?.focus();
      addedId.current = '';
    }
  }, [drafts]);

  function edit(id: string, patch: Partial<Draft>) {
    setDrafts((current) => current.map((draft) => draft.id === id ? { ...draft, ...patch } : draft));
    setValidation((current) => ({ ...current, [id]: {} }));
    setError('');
  }

  function addAccount() {
    const draft = blankDraft();
    addedId.current = draft.id;
    setDrafts((current) => [...current, draft]);
    setError('');
  }

  function reviewBalances(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const errors: typeof validation = {};
    const entries: Account[] = [];
    for (const draft of drafts) {
      if (draft.archived && draft.original) {
        entries.push({ ...draft.original, archived: true });
        continue;
      }
      const name = draft.name.trim();
      const paise = parseAmount(draft.amount);
      if (!name || paise === null || (!draft.checked && (draft.original?.paise !== paise || draft.original?.type !== draft.type))) {
        errors[draft.id] = {
          name: !name ? 'Enter an account name.' : undefined,
          amount: paise === null ? (draft.amount.trim() ? 'Enter a rupee amount with up to two decimal places.' : 'Enter the balance. Use 0 if it’s zero.') : undefined,
          checked: paise !== null && !draft.checked && (draft.original?.paise !== paise || draft.original?.type !== draft.type)
            ? 'Confirm this balance to continue.' : undefined,
        };
        continue;
      }
      entries.push({ id: draft.id, name, type: draft.type, paise, archived: false, verifiedAt: draft.original?.verifiedAt ?? '' });
    }
    setValidation(errors);
    const firstId = Object.keys(errors)[0];
    if (firstId) {
      const first = errors[firstId];
      document.getElementById(`${first.name ? 'name' : first.amount ? 'amount' : 'checked'}-${firstId}`)?.focus();
      return;
    }
    if (!entries.length) {
      setError('Add an account before reviewing balances.');
      return;
    }
    if (!Number.isSafeInteger(totalPaise(activeAccounts(entries)))) {
      setError('The combined balance is too large. Check the account amounts and try again.');
      return;
    }
    if (!drafts.some(({ checked, archived, name, original }) => !original || archived !== original.archived || (!archived && (checked || name.trim() !== original.name)))) {
      setError('Check a balance or make a change before saving.');
      return;
    }
    setReview(entries);
  }

  async function saveBalances(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!review || busy) return;
    setBusy(true);
    setError('');
    try {
      const recordedAt = new Date().toISOString();
      const verified = new Set(drafts.filter((draft) => !draft.archived && draft.checked).map(({ id }) => id));
      const accounts = review.map((entry) => verified.has(entry.id) ? { ...entry, verifiedAt: recordedAt } : entry);
      await onSave({ accounts, snapshots: [...data.snapshots, makeSnapshot(accounts, recordedAt)] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The balances could not be saved. Try again.');
      setBusy(false);
    }
  }

  if (review) {
    const accounts = activeAccounts(review);
    const checked = drafts.filter((draft) => !draft.archived && draft.checked).length;
    return (
      <form onSubmit={saveBalances} className="narrow editor">
        <div className="page-heading"><div><h1 ref={title} tabIndex={-1}>Review balances</h1><p>Check the new total before saving a snapshot.</p></div></div>
        <section className="review-card card" aria-labelledby="new-total">
          <h2 id="new-total">New total tracked wealth</h2>
          <p className="review-total">{formatMoney(totalPaise(accounts))}</p>
          <p className="muted">{checked} {checked === 1 ? 'balance' : 'balances'} marked as verified</p>
          {accounts.length > 0 && <ul className="review-list">
            {accounts.map((account) => (
              <li key={account.id}><span>{account.name}</span><strong>{formatMoney(account.paise)}</strong></li>
            ))}
          </ul>}
        </section>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={() => { setReview(null); setError(''); }}>Back to edit</button>
          <button className="button primary" disabled={busy}><Save size={17} aria-hidden="true" />{busy ? 'Saving…' : 'Save balances'}</button>
        </div>
        {!busy && <button type="button" className="text-button cancel-edit" onClick={onCancel}>Discard changes</button>}
      </form>
    );
  }

  return (
    <form className="narrow editor" onSubmit={reviewBalances} noValidate>
      <div className="page-heading editor-heading">
        <div><h1 ref={title} tabIndex={-1}>Update balances</h1><p>Mark each balance you’ve checked, even when it stays the same.</p></div>
        <button className="icon-button" aria-label="Close balance editor" type="button" onClick={onCancel}><X size={20} /></button>
      </div>

      {drafts.filter(({ archived }) => !archived).map((draft) => {
        const descriptor = accountTypes[draft.type];
        const issues = validation[draft.id];
        return (
          <fieldset className="card edit-card" key={draft.id} aria-label={draft.original?.name ?? 'New account'}>
            <div className="edit-card-heading">
              <h2>{draft.original?.name ?? 'New account'}</h2>
              {draft.original ? (
                <button type="button" className="text-button" aria-label={`Archive ${draft.original.name}`} onClick={() => edit(draft.id, { archived: true })}><Archive size={16} aria-hidden="true" /> Archive</button>
              ) : drafts.length > 1 && (
                <button type="button" className="text-button" aria-label="Remove new account" onClick={() => setDrafts((current) => current.filter(({ id }) => id !== draft.id))}><X size={16} aria-hidden="true" /> Remove</button>
              )}
            </div>
            <div className="edit-fields">
              <label className="field">
                <span>Account name</span>
                <input id={`name-${draft.id}`} placeholder={descriptor.placeholder} maxLength={80} value={draft.name}
                  onChange={(event) => edit(draft.id, { name: event.target.value })} aria-invalid={Boolean(issues?.name)}
                  aria-describedby={issues?.name ? `name-error-${draft.id}` : undefined} required />
                {issues?.name && <span className="field-error" id={`name-error-${draft.id}`}>{issues.name}</span>}
              </label>
              <label className="field">
                <span>Account type</span>
                <span className="select-wrap">
                  <select value={draft.type} onChange={(event) => edit(draft.id, { type: event.target.value as AccountType, checked: false })}>
                    {Object.entries(accountTypes).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
                  </select>
                  <ChevronDown size={16} aria-hidden="true" />
                </span>
              </label>
              <label className="field amount-field">
                <span>Current balance</span>
                <span className="money-input"><span aria-hidden="true">₹</span>
                  <input id={`amount-${draft.id}`} inputMode="decimal" maxLength={30} placeholder="0" value={draft.amount}
                    onChange={(event) => edit(draft.id, { amount: event.target.value, checked: false })} aria-invalid={Boolean(issues?.amount)}
                    aria-describedby={`hint-${draft.id}${issues?.amount ? ` amount-error-${draft.id}` : ''}`} required />
                </span>
                <span className="field-hint" id={`hint-${draft.id}`}>{descriptor.hint}</span>
                {issues?.amount && <span className="field-error" id={`amount-error-${draft.id}`}>{issues.amount}</span>}
              </label>
            </div>
            <label className="check-field">
              <input id={`checked-${draft.id}`} type="checkbox" checked={draft.checked} onChange={(event) => edit(draft.id, { checked: event.target.checked })}
                aria-invalid={Boolean(issues?.checked)} aria-describedby={issues?.checked ? `check-error-${draft.id}` : undefined} />
              <span>I verified this balance{draft.original && <small>Last verified {formatDate(draft.original.verifiedAt)}</small>}</span>
            </label>
            {issues?.checked && <p className="field-error" id={`check-error-${draft.id}`}>{issues.checked}</p>}
          </fieldset>
        );
      })}

      <button type="button" className="button add-another" onClick={addAccount}><Plus size={19} aria-hidden="true" /> Add account</button>

      {drafts.some(({ archived }) => archived) && (
        <section className="card archived-card" aria-labelledby="archived-title">
          <h2 id="archived-title">Archived accounts</h2>
          {drafts.filter(({ archived }) => archived).map((draft) => (
            <div className="archived-row" key={draft.id}>
              <div><strong>{draft.original?.name}</strong><span>{draft.original?.archived ? 'Archived' : 'Will be archived when saved'}</span></div>
              <button type="button" className="button secondary" aria-label={`${draft.original?.archived ? 'Reactivate' : 'Undo archiving'} ${draft.original?.name}`}
                onClick={() => edit(draft.id, { archived: false })}><RotateCcw size={16} aria-hidden="true" />{draft.original?.archived ? 'Reactivate' : 'Undo'}</button>
            </div>
          ))}
        </section>
      )}

      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="form-actions">
        <button type="button" className="button secondary" onClick={onCancel}>Cancel</button>
        <button className="button primary">Review new total</button>
      </div>
    </form>
  );
}
