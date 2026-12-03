import fs from 'node:fs';

/**
 * Full government yield curve (3M,1Y,2Y,5Y,10Y,30Y) for non-USA countries.
 * Quotes: TradingView TVC:* (daily merge → builds history).
 * Bootstrap 10Y Japan: FRED IRLTLT01JPM156N when available.
 */
const UA = 'MacroWatch/1.9 (+https://hossein7935.github.io/)';

const LEGS = [
  { tenor: '3M', suffix: 'y3m' },
  { tenor: '1Y', suffix: 'y1y' },
  { tenor: '2Y', suffix: 'y2y' },
  { tenor: '5Y', suffix: 'y5y' },
  { tenor: '10Y', suffix: 'y10y' },
  { tenor: '30Y', suffix: 'y30y' }
];

const TV = {
  JPN: {
    '3M': { ticker: 'TVC:JP03M', isPrice: true },
    '1Y': { ticker: 'TVC:JP01Y' },
    '2Y': { ticker: 'TVC:JP02Y' },
    '5Y': { ticker: 'TVC:JP05Y' },
    '10Y': { ticker: 'TVC:JP10Y' },
    '30Y': { ticker: 'TVC:JP30Y' }
  },
  FRA: {
    '3M': { ticker: 'TVC:FR03M', isPrice: true },
    '1Y': { ticker: 'TVC:FR01Y' },
    '2Y': { ticker: 'TVC:FR02Y' },
    '5Y': { ticker: 'TVC:FR05Y' },
    '10Y': { ticker: 'TVC:FR10Y' },
    '30Y': { ticker: 'TVC:FR30Y' }
  },
  AUS: {
    '3M': { ticker: 'TVC:AU03M', isPrice: true },
    '1Y': { ticker: 'TVC:AU01Y' },
    '2Y': { ticker: 'TVC:AU02Y' },
    '5Y': { ticker: 'TVC:AU05Y' },
    '10Y': { ticker: 'TVC:AU10Y' },
    '30Y': { ticker: 'TVC:AU30Y' }
  },
  CHN: {
    '1Y': { ticker: 'TVC:CN01Y' },
    '2Y': { ticker: 'TVC:CN02Y' },
    '5Y': { ticker: 'TVC:CN05Y' },
    '10Y': { ticker: 'TVC:CN10Y' },
    '30Y': { ticker: 'TVC:CN30Y' }
  }
};

function mergeSeries(prev, next) {
  const map = new Map();
  for (const p of prev || []) {
    if (p?.period && Number.isFinite(Number(p.value)))
      map.set(String(p.period).slice(0, 10), Number(p.value));
  }
  for (const p of next || []) {
    if (p?.period && Number.isFinite(Number(p.value)))
      map.set(String(p.period).slice(0, 10), Number(p.value));
  }
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([period, value]) => ({
      period,
      value: Math.round(value * 10000) / 10000
    }));
}

function priceToYield(price) {
  const p = Number(price);
  if (!Number.isFinite(p)) return null;
  if (p > 50 && p < 100.5) return Math.round((100 - p) * 4 * 1000) / 1000;
  return Math.round(p * 1000) / 1000;
}

async function tradingViewQuotes(tickers) {
  const r = await fetch('https://scanner.tradingview.com/global/scan', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': UA
    },
    body: JSON.stringify({
      symbols: { tickers, query: { types: [] } },
      columns: ['close', 'description']
    }),
    signal: AbortSignal.timeout(45000),
    cache: 'no-store'
  });
  if (!r.ok) throw new Error(`TradingView HTTP ${r.status}`);
  const j = await r.json();
  const by = {};
  for (const row of j.data || []) {
    by[row.s] = { value: row.d?.[0], description: row.d?.[1] };
  }
  return by;
}

async function fredSeries(id, start = '2015-01-01') {
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${start}`;
  const r = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'text/csv' },
    signal: AbortSignal.timeout(90000),
    cache: 'no-store'
  });
  if (!r.ok) throw new Error(`${id} HTTP ${r.status}`);
  const text = await r.text();
  if (text.trim().startsWith('<')) throw new Error(`${id} HTML`);
  const out = [];
  for (const line of text.trim().split(/\r?\n/).slice(1)) {
    const [date, val] = line.split(',');
    if (!date || val === '.' || val == null || val === '') continue;
    const v = Number(val);
    if (!Number.isFinite(v)) continue;
    out.push({ period: date.slice(0, 10), value: Math.round(v * 1000) / 1000 });
  }
  if (!out.length) throw new Error(`${id} empty`);
  return out;
}

const payload = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const histories = payload.histories || {};
const data = payload.data || {};
const errors = [];
const today = new Date().toISOString().slice(0, 10);

const allTickers = [];
for (const cfg of Object.values(TV)) {
  for (const leg of Object.values(cfg)) allTickers.push(leg.ticker);
}

let quotes = {};
try {
  quotes = await tradingViewQuotes([...new Set(allTickers)]);
} catch (e) {
  errors.push(`Country yields TV: ${e.message}`);
}

for (const [ccy, legs] of Object.entries(TV)) {
  data[ccy] = data[ccy] || {};
  for (const [tenor, meta] of Object.entries(legs)) {
    const leg = LEGS.find(l => l.tenor === tenor);
    if (!leg) continue;
    const histKey = `${ccy}-${leg.suffix}`;
    const q = quotes[meta.ticker];
    let value = q?.value;
    if (meta.isPrice && value != null) value = priceToYield(value);
    if (value == null || !Number.isFinite(Number(value))) {
      errors.push(`${ccy} ${tenor}: kein Wert (${meta.ticker})`);
      continue;
    }
    value = Math.round(Number(value) * 10000) / 10000;
    const point = { period: today, value };
    histories[histKey] = mergeSeries(histories[histKey], [point]);
    if (tenor === '2Y') {
      data[ccy].y2 = { value, date: today, source: `TradingView · ${meta.ticker}` };
      histories[`${ccy}-y2`] = mergeSeries(histories[`${ccy}-y2`], [point]);
    }
    if (tenor === '10Y') {
      data[ccy].y10 = { value, date: today, source: `TradingView · ${meta.ticker}` };
      histories[`${ccy}-y10`] = mergeSeries(histories[`${ccy}-y10`], [point]);
    }
  }
}

try {
  const s = await fredSeries('IRLTLT01JPM156N', '2015-01-01');
  histories['JPN-y10y'] = mergeSeries(histories['JPN-y10y'], s);
  histories['JPN-y10'] = mergeSeries(histories['JPN-y10'], s);
  const last = histories['JPN-y10y'].at(-1);
  if (last) {
    data.JPN = data.JPN || {};
    data.JPN.y10 = {
      value: last.value,
      date: last.period,
      source: 'FRED · IRLTLT01JPM156N + TradingView TVC:JP10Y'
    };
  }
  console.log('JPN 10Y FRED', s.length, s[0]?.period, '→', s.at(-1)?.period);
} catch (e) {
  errors.push(`JPN 10Y FRED: ${e.message}`);
}

for (const ccy of Object.keys(TV)) {
  const y10 = histories[`${ccy}-y10y`] || histories[`${ccy}-y10`] || [];
  const y2 = histories[`${ccy}-y2y`] || histories[`${ccy}-y2`] || [];
  if (!y10.length || !y2.length) continue;
  const m2 = new Map(y2.map(p => [String(p.period).slice(0, 10), Number(p.value)]));
  const spread = [];
  for (const p of y10) {
    const d = String(p.period).slice(0, 10);
    if (!m2.has(d)) continue;
    spread.push({
      period: d,
      value: Math.round((Number(p.value) - m2.get(d)) * 10000) / 10000
    });
  }
  if (spread.length) {
    histories[`${ccy}-t10y2y`] = mergeSeries(histories[`${ccy}-t10y2y`], spread);
    const last = histories[`${ccy}-t10y2y`].at(-1);
    data[ccy] = data[ccy] || {};
    data[ccy].t10y2y = {
      value: last.value,
      date: last.period,
      source: 'Derived · 10Y − 2Y'
    };
  }
}

payload.histories = histories;
payload.data = data;
payload.updatedAt = new Date().toISOString();
payload.errors = [
  ...(payload.errors || []).filter(e => !/Country yields|JPN 10Y FRED|JPN 3M|JPN 1Y/i.test(e)),
  ...errors
];
fs.writeFileSync('data.json', JSON.stringify(payload, null, 2) + '\n');
console.log(
  'country-yields',
  Object.keys(TV)
    .map(c => {
      const n = LEGS.map(l => (histories[`${c}-${l.suffix}`] || []).length);
      return `${c}:[${n.join(',')}]`;
    })
    .join(' ')
);
