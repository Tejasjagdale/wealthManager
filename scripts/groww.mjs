const api = 'https://api.groww.in';
const catalogUrl = 'https://growwapi-assets.groww.in/instruments/instrument.csv';

export class GrowwError extends Error {}

async function getPayload(path, token, params) {
  const url = new URL(path, api);
  if (params) url.search = new URLSearchParams(params).toString();
  const response = await fetch(url, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, 'X-API-VERSION': '1.0' },
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  });
  if (response.status === 401 || response.status === 403) {
    throw new GrowwError('Groww denied access. Generate a fresh access token and check that your plan includes Live Data.');
  }
  if (response.status === 429) throw new GrowwError('Groww is limiting requests. Wait a moment and try again.');
  const result = response.ok ? await response.json() : null;
  if (result?.error?.code === 'GA005') {
    throw new GrowwError('Groww denied access. Generate a fresh access token and check that your plan includes Live Data.');
  }
  if (result?.status !== 'SUCCESS' || !result.payload) {
    throw new GrowwError('Groww could not return your balances. Check API access and try again.');
  }
  return result.payload;
}

function toPaise(rupees) {
  const paise = Math.round(rupees * 100);
  if (typeof rupees !== 'number' || rupees < 0 || !Number.isSafeInteger(paise)) {
    throw new GrowwError('Groww returned an amount that Stillworth could not use.');
  }
  return paise;
}

function csvFields(line) {
  return line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)
    .map((field) => field.trim().replace(/^"|"$/g, '').replaceAll('""', '"'));
}

async function getSymbols(holdings) {
  const response = await fetch(catalogUrl, { redirect: 'error', signal: AbortSignal.timeout(25_000) });
  if (!response.ok) throw new GrowwError('Groww’s instrument list is unavailable. Try again in a moment.');
  const [header, ...lines] = (await response.text()).split('\n');
  const columns = csvFields(header);
  const exchangeIndex = columns.indexOf('exchange');
  const segmentIndex = columns.indexOf('segment');
  const symbolIndex = columns.indexOf('trading_symbol');
  const isinIndex = columns.indexOf('isin');
  if ([exchangeIndex, segmentIndex, symbolIndex, isinIndex].includes(-1)) {
    throw new GrowwError('Groww returned an unrecognized instrument list.');
  }

  const wanted = new Map(holdings.map((holding) => [holding.isin, holding.trading_symbol]));
  const candidates = new Map();
  for (const line of lines) {
    if (!line.includes(',CASH,') && !line.includes(',"CASH",')) continue;
    const fields = csvFields(line);
    const exchange = fields[exchangeIndex];
    const isin = fields[isinIndex];
    const symbol = fields[symbolIndex];
    if (!wanted.has(isin) || fields[segmentIndex] !== 'CASH' || !['NSE', 'BSE'].includes(exchange) || !symbol) continue;
    const score = Number(symbol === wanted.get(isin)) * 2 + Number(exchange === 'NSE');
    if (!candidates.has(isin) || candidates.get(isin).score < score) {
      candidates.set(isin, { score, symbol: `${exchange}_${symbol}` });
    }
  }
  return holdings.map((holding) => {
    const match = candidates.get(holding.isin);
    if (!match) throw new GrowwError('A Groww holding could not be matched to a market price. Enter your holdings value manually.');
    return match.symbol;
  });
}

export async function readGrowwBalances(token) {
  const [funds, portfolio] = await Promise.all([
    getPayload('/v1/margins/detail/user', token),
    getPayload('/v1/holdings/user', token),
  ]);
  const cashPaise = toPaise(funds.clear_cash);
  if (!Array.isArray(portfolio.holdings) || !portfolio.holdings.every((holding) =>
    holding && Number.isSafeInteger(holding.quantity) && holding.quantity >= 0 &&
    (holding.quantity === 0 || (typeof holding.isin === 'string' && /^[A-Z0-9]{12}$/.test(holding.isin))))) {
    throw new GrowwError('Groww returned holdings that Stillworth could not read.');
  }

  const holdings = portfolio.holdings.filter(({ quantity }) => quantity > 0);
  const symbols = holdings.length ? await getSymbols(holdings) : [];
  const uniqueSymbols = [...new Set(symbols)];
  const prices = new Map();
  for (let offset = 0; offset < uniqueSymbols.length; offset += 50) {
    const batch = uniqueSymbols.slice(offset, offset + 50);
    const quotes = await getPayload('/v1/live-data/ltp', token, { segment: 'CASH', exchange_symbols: batch.join(',') });
    for (const symbol of batch) {
      const price = quotes[symbol];
      if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
        throw new GrowwError('Groww did not return a price for every holding. Try again or enter your holdings value manually.');
      }
      prices.set(symbol, price);
    }
  }
  const holdingsPaise = toPaise(holdings.reduce((total, { quantity }, index) => total + quantity * prices.get(symbols[index]), 0));
  return { cashPaise, holdingsPaise };
}
