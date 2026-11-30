import { CalendarDays, ChevronDown, History as HistoryIcon, MoveDownRight, MoveUpRight } from 'lucide-react';
import { useState } from 'react';
import { formatDate, formatMoney, formatPercent, totalPaise, type Snapshot } from '../lib/wealth';
import { AccountList } from './overview';

export function History({ snapshots, onOverview }: { snapshots: Snapshot[]; onOverview: () => void }) {
  const newestFirst = [...snapshots].reverse();
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const from = newestFirst.find(({ id }) => id === fromId) ?? newestFirst[1];
  const to = newestFirst.find(({ id }) => id === toId) ?? newestFirst[0];
  const fromTotal = from ? totalPaise(from.accounts) : 0;
  const toTotal = to ? totalPaise(to.accounts) : 0;
  const change = toTotal - fromTotal;

  return (
    <>
      <div className="page-heading"><div><h1>History</h1><p>Compare the snapshots saved with your balance updates.</p></div></div>
      <div className="history-grid">
        <section className="card history-card" aria-labelledby="change-title">
          <h2 id="change-title">Change in tracked wealth</h2>
          {from && to ? (
            <>
              <div className="compare-fields">
                {([
                  { label: 'From', value: from.id, set: setFromId },
                  { label: 'To', value: to.id, set: setToId },
                ]).map(({ label, value, set }) => (
                  <label className="field" key={label}>
                    <span>{label}</span>
                    <span className="select-wrap">
                      <select value={value} onChange={(event) => set(event.target.value)}>
                        {newestFirst.map((snapshot) => <option key={snapshot.id} value={snapshot.id}>{formatDate(snapshot.recordedAt, true)}</option>)}
                      </select>
                      <ChevronDown size={16} aria-hidden="true" />
                    </span>
                  </label>
                ))}
              </div>
              <div className="change-result" aria-live="polite">
                <p className={`change-amount ${change < 0 ? 'loss' : change > 0 ? 'gain' : ''}`}>
                  {change < 0 ? <MoveDownRight size={25} aria-hidden="true" /> : change > 0 && <MoveUpRight size={25} aria-hidden="true" />}
                  {formatMoney(change, true)}
                </p>
                <p className="change-percent">{fromTotal > 0 ? formatPercent(change / fromTotal, true) : 'Percent unavailable from ₹0'}</p>
              </div>
              <div className="comparison-totals">
                <div><span>From total</span><strong>{formatMoney(fromTotal)}</strong></div>
                <div><span>To total</span><strong>{formatMoney(toTotal)}</strong></div>
              </div>
              <p className="history-note">Deposits and withdrawals also affect this change.</p>
            </>
          ) : (
            <div className="empty-state">
              <span className="empty-icon"><HistoryIcon size={23} aria-hidden="true" /></span>
              <h3>{to ? 'One snapshot saved' : 'No snapshots yet'}</h3>
              <p>{to ? 'Save another balance update to compare your totals.' : 'Your first snapshot appears here when you save your balances.'}</p>
              <button className="button secondary" onClick={onOverview}>Go to Overview</button>
            </div>
          )}
        </section>

        <section className="card snapshots-card" aria-labelledby="snapshots-title">
          <div className="section-heading"><h2 id="snapshots-title">Saved snapshots</h2><span>{snapshots.length}</span></div>
          {newestFirst.length > 0 ? newestFirst.map((snapshot) => (
            <details className="snapshot" key={snapshot.id}>
              <summary>
                <CalendarDays size={18} aria-hidden="true" />
                <time dateTime={snapshot.recordedAt}>{formatDate(snapshot.recordedAt, true)}</time>
                <strong>{formatMoney(totalPaise(snapshot.accounts))}</strong>
                <ChevronDown className="category-chevron" size={16} aria-hidden="true" />
              </summary>
              {snapshot.accounts.length > 0 ? <AccountList accounts={snapshot.accounts} /> : <p className="category-empty">No active accounts in this snapshot.</p>}
            </details>
          )) : <p className="snapshot-empty">Saved balances and verification dates will appear here.</p>}
        </section>
      </div>
    </>
  );
}
