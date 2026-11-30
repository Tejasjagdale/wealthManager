export const categories = ['Cash', 'Investments', 'Retirement'] as const;
export type Category = (typeof categories)[number];

export const accountTypes = {
  bank: { label: 'Bank account', category: 'Cash', placeholder: 'e.g. HDFC savings', hint: 'Enter the current balance in this bank account.' },
  brokerCash: { label: 'Broker cash', category: 'Cash', placeholder: 'e.g. Groww cash', hint: 'Enter the actual cash balance. Exclude trading margin and the value of your holdings.' },
  demat: { label: 'Demat investments', category: 'Investments', placeholder: 'e.g. Groww shares', hint: 'Use the current market value of holdings only. Exclude cash, margin, original cost and any combined broker total.' },
  epf: { label: 'EPF', category: 'Retirement', placeholder: 'e.g. My EPF', hint: 'Enter the current balance shown in your EPF statement.' },
  nps: { label: 'NPS', category: 'Retirement', placeholder: 'e.g. My NPS', hint: 'Enter the current value shown in your NPS statement.' },
} as const satisfies Record<string, { label: string; category: Category; placeholder: string; hint: string }>;

export type AccountType = keyof typeof accountTypes;

export interface AccountValue {
  id: string;
  name: string;
  type: AccountType;
  paise: number;
  verifiedAt: string;
}

export interface Account extends AccountValue {
  archived: boolean;
}

export interface Snapshot {
  id: string;
  recordedAt: string;
  accounts: AccountValue[];
}

export interface WealthData {
  accounts: Account[];
  snapshots: Snapshot[];
}

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0,
});
const indianDigits = new Intl.NumberFormat('en-IN');
const percent = new Intl.NumberFormat('en-IN', { style: 'percent', maximumFractionDigits: 1 });
const date = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata',
});
const dateTime = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Kolkata',
});

export function formatMoney(paise: number, showSign = false) {
  const absolute = BigInt(Math.abs(paise));
  const rupees = inr.format(absolute / 100n);
  const cents = absolute % 100n;
  const sign = paise < 0 ? '−' : showSign && paise > 0 ? '+' : '';
  return sign + rupees + (cents ? `.${String(cents).padStart(2, '0')}` : '');
}

export function formatPercent(ratio: number, showSign = false) {
  const display = percent.format(Math.abs(ratio));
  if (ratio === 0) return display;
  const sign = ratio < 0 ? '−' : showSign ? '+' : '';
  return display === '0%' ? `${sign}<0.1%` : sign + display;
}

export function formatDate(value: string, includeTime = false) {
  return (includeTime ? dateTime : date).format(new Date(value));
}

export function toAmountInput(paise: number) {
  const value = BigInt(paise);
  const cents = value % 100n;
  return `${indianDigits.format(value / 100n)}${cents ? `.${String(cents).padStart(2, '0')}` : ''}`;
}

export function parseAmount(input: string): number | null {
  const value = input.trim().replace(/^₹\s*/, '');
  if (value.length > 30 || !/^(?:(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) return null;
  const [whole, fraction = ''] = value.replaceAll(',', '').split('.');
  const paise = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  return paise <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(paise) : null;
}

export function totalPaise(accounts: readonly AccountValue[]) {
  return accounts.reduce((total, account) => total + account.paise, 0);
}

export function activeAccounts(accounts: Account[]) {
  return accounts.filter((account) => !account.archived);
}

export function makeSnapshot(accounts: Account[], recordedAt: string): Snapshot {
  return {
    id: crypto.randomUUID(),
    recordedAt,
    accounts: activeAccounts(accounts).map(({ id, name, type, paise, verifiedAt }) => ({ id, name, type, paise, verifiedAt })),
  };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);
}

function isAccountValue(value: unknown): value is AccountValue {
  return isRecord(value) && isId(value.id) && typeof value.name === 'string' && value.name.trim().length > 0
    && value.name.length <= 80 && typeof value.type === 'string' && Object.hasOwn(accountTypes, value.type)
    && typeof value.paise === 'number' && Number.isSafeInteger(value.paise) && value.paise >= 0 && isTimestamp(value.verifiedAt);
}

function isAccount(value: unknown): value is Account {
  return isRecord(value) && typeof value.archived === 'boolean' && isAccountValue(value);
}

function uniqueIds(rows: Array<{ id: string }>) {
  return new Set(rows.map(({ id }) => id)).size === rows.length;
}

function isSnapshot(value: unknown): value is Snapshot {
  if (!isRecord(value) || !isId(value.id) || !isTimestamp(value.recordedAt) || !Array.isArray(value.accounts)) return false;
  return value.accounts.every(isAccountValue)
    && uniqueIds(value.accounts) && Number.isSafeInteger(totalPaise(value.accounts));
}

export function validateData(value: unknown): value is WealthData {
  if (!isRecord(value) || !Array.isArray(value.accounts) || !Array.isArray(value.snapshots)) return false;
  const { accounts, snapshots } = value;
  if (!accounts.every(isAccount) || !snapshots.every(isSnapshot) || !uniqueIds(accounts) || !uniqueIds(snapshots)
    || !Number.isSafeInteger(totalPaise(activeAccounts(accounts)))) return false;
  const accountIds = new Set(accounts.map(({ id }) => id));
  return snapshots.every((snapshot) => snapshot.accounts.every(({ id }) => accountIds.has(id)));
}
