import { CalendarDays, ChevronDown, CircleHelp, Landmark, LineChart, Plus, RefreshCw, Sprout } from 'lucide-react';
import { accountTypes, activeAccounts, categories, formatDate, formatMoney, formatPercent, totalPaise, type AccountValue, type WealthData } from '../lib/wealth';

const categoryIcons = { Cash: Landmark, Investments: LineChart, Retirement: Sprout };

export function AccountList({ accounts }: { accounts: AccountValue[] }) {
  return (
    <ul className="account-list">
      {accounts.map((account) => (
        <li key={account.id}>
          <div>
            <strong className="account-name">{account.name}</strong>
            <span className="account-meta">{accountTypes[account.type].label}</span>
          </div>
          <div className="account-figures">
            <strong>{formatMoney(account.paise)}</strong>
            <span className="account-meta">Verified <time dateTime={account.verifiedAt}>{formatDate(account.verifiedAt)}</time></span>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Overview({ data, onUpdate }: { data: WealthData; onUpdate: () => void }) {
  const accounts = activeAccounts(data.accounts);
  const total = totalPaise(accounts);
  const firstAccount = data.accounts.length === 0;
  const latest = data.snapshots.at(-1);
  const groups = categories.map((category) => {
    const entries = accounts.filter((account) => accountTypes[account.type].category === category);
    const amount = totalPaise(entries);
    return { category, entries, amount, share: total ? amount / total : 0 };
  });

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Overview</h1>
          <p>See what you own and where it’s held.</p>
        </div>
        {latest && (
          <div className="date-label"><CalendarDays size={16} aria-hidden="true" />
            <span>Last saved <time dateTime={latest.recordedAt}>{formatDate(latest.recordedAt)}</time></span>
          </div>
        )}
      </div>

      <div className="dashboard-grid">
        <section className="wealth-card" aria-labelledby="wealth-label">
          <div className="wealth-art" aria-hidden="true">
            <span /><span /><span /><span /><span /><span /><span />
          </div>
          <h2 id="wealth-label">Total tracked wealth</h2>
          <p className="wealth-total">{formatMoney(total)}</p>
          <p className="wealth-detail">{firstAccount ? 'No balances entered yet' : accounts.length === 0 ? 'No active accounts' : `${accounts.length} ${accounts.length === 1 ? 'account' : 'accounts'} tracked`}</p>
          <button type="button" className="button hero-button" onClick={onUpdate}>
            {firstAccount ? <Plus size={20} aria-hidden="true" /> : <RefreshCw size={18} aria-hidden="true" />}
            {firstAccount ? 'Add my first account' : 'Update balances'}
          </button>
        </section>

        <section className="allocation card" aria-labelledby="allocation-label">
          <h2 id="allocation-label">Allocation</h2>
          <div className="allocation-bar" aria-hidden="true">
            {groups.filter(({ share }) => share > 0).map(({ category, share }) => (
              <span key={category} className={category.toLowerCase()} style={{ flexGrow: share }} />
            ))}
          </div>
          <ul className="allocation-list">
            {groups.map(({ category, amount, share }) => (
              <li key={category} className={category.toLowerCase()}>
                <span className="allocation-name"><span className="allocation-dot" />{category}</span>
                <span className="allocation-percent">{formatPercent(share)}</span>
                <strong>{formatMoney(amount)}</strong>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="accounts-section" aria-labelledby="accounts-title">
        <div className="section-heading">
          <h2 id="accounts-title">Accounts</h2>
          <span>{accounts.length} {accounts.length === 1 ? 'account' : 'accounts'}</span>
        </div>
        <div className="category-list">
          {groups.map(({ category, entries, amount }) => {
            const Icon = categoryIcons[category];
            return (
              <details className={`category card ${category.toLowerCase()}`} key={category}>
                <summary>
                  <span className="category-icon"><Icon size={21} strokeWidth={1.8} aria-hidden="true" /></span>
                  <span className="category-text">
                    <strong>{category}</strong>
                    <span>{category === 'Cash' ? 'Bank accounts and broker cash' : category === 'Investments' ? 'Current demat holdings' : 'EPF and NPS'}</span>
                  </span>
                  <strong className="category-amount">{formatMoney(amount)}</strong>
                  <ChevronDown className="category-chevron" size={18} aria-hidden="true" />
                </summary>
                {entries.length > 0 ? <AccountList accounts={entries} /> : <p className="category-empty">No {category.toLowerCase()} accounts yet.</p>}
              </details>
            );
          })}
        </div>
        {firstAccount && <div className="account-tip"><CircleHelp size={17} aria-hidden="true" /> <span>Add balances manually or <a className="inline-link" href="#settings">connect Groww</a>.</span></div>}
      </section>
    </>
  );
}
