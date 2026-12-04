import fs from 'node:fs';

/**
 * Full government yield curve (3M,1Y,2Y,5Y,10Y,30Y) for non-USA countries.
 * Japan: official MOF jgbcm_all.csv (daily history since 1974) + TradingView live.
 * Others: TradingView daily merge; DE is handled by fetch-us-de-curve.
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

/** Japanese era date → YYYY-MM-DD (MOF jgbcm files) */
function parseMofDate(s) {
  const m = String(s).trim().match(/^([A-Z])(\d{1,2})\.(\d{1,2})\.(\d{1,2})$/i);
  if (!m) return null;
  const era = m[1].toUpperCase();
  let y = Number(m[2]);
  const mo = Number(m[3]);
  const d = Number(m[4]);
  const base = { M: 1867, T: 1911, S: 1925, H: 1988, R: 2018 }[era];
  if (base == null) return null;
  y = base + y;
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/**
 * MOF Japan: https://www.mof.go.jp/jgbs/reference/interest_rate/data/jgbcm_all.csv
 * Columns: date,1Y,2Y,3Y,4Y,5Y,6Y,7Y,8Y,9Y,10Y,15Y,20Y,25Y,30Y,40Y
 */
async function fetchMofJapanCurve() {
  const url = 'https://www.mof.go.jp/jgbs/reference/interest_rate/data/jgbcm_all.csv';
  const r = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'text/csv,*/*' },
    signal: AbortSignal.timeout(120000),
    cache: 'no-store'
  });
  if (!r.ok) throw new Error(`MOF HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  let text;
  try {
    text = new TextDecoder('shift_jis').decode(buf);
  } catch {
    text = buf.toString('latin1');
  }
  const lines = text.split(/\r?\n/).filter(Boolean);
  // col: 0=date,1=1Y,2=2Y,...,5=5Y,10=10Y,14=30Y
  const series = {
    y1y: [],
    y2y: [],
    y5y: [],
    y10y: [],
    y30y: []
  };
  const colMap = { y1y: 1, y2y: 2, y5y: 5, y10y: 10, y30y: 14 };
  for (let i = 0; i < lines.length; i++) {
    const parts = lines[i].split(',');
    if (parts.length < 11) continue;
    const period = parseMofDate(parts[0]);
    if (!period) continue;
    // keep from 2010 for dashboard size, still multi-year depth
    if (period < '2010-01-01') continue;
    for (const [key, col] of Object.entries(colMap)) {
      const raw = (parts[col] || '').trim();
      if (!raw || raw === '-' || raw === '―') continue;
      const v = Number(raw);
      if (!Number.isFinite(v)) continue;
      series[key].push({ period, value: Math.round(v * 1000) / 1000 });
    }
  }
  for (const k of Object.keys(series)) {
    // dedupe by date
    const map = new Map(series[k].map(p => [p.period, p.value]));
    series[k] = [...map.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([period, value]) => ({ period, value }));
  }
  if (!series.y10y.length) throw new Error('MOF empty after parse');
  return series;
}

const payload = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const histories = payload.histories || {};
const data = payload.data || {};
const errors = [];
const today = new Date().toISOString().slice(0, 10);

// --- Japan MOF full curve history ---
try {
  const mof = await fetchMofJapanCurve();
  for (const [suffix, pts] of Object.entries(mof)) {
    histories[`JPN-${suffix}`] = mergeSeries(histories[`JPN-${suffix}`], pts);
  }
  // mirror short card keys
  histories['JPN-y2'] = mergeSeries(histories['JPN-y2'], mof.y2y);
  histories['JPN-y10'] = mergeSeries(histories['JPN-y10'], mof.y10y);
  console.log(
    'MOF Japan',
    Object.entries(mof)
      .map(([k, v]) => `${k}:${v.length}`)
      .join(' '),
    mof.y10y[0]?.period,
    '→',
    mof.y10y.at(-1)?.period
  );
} catch (e) {
  errors.push(`JPN MOF curve: ${e.message}`);
  console.error('MOF', e.message);
}

// 3M proxy from FRED Japan short rate
try {
  const s = await fredSeries('IR3TIB01JPM156N', '2010-01-01');
  histories['JPN-y3m'] = mergeSeries(histories['JPN-y3m'], s);
  console.log('JPN 3M FRED', s.length, s[0]?.period, '→', s.at(-1)?.period);
} catch (e) {
  errors.push(`JPN 3M FRED: ${e.message}`);
}

// --- TradingView live quotes (all countries) ---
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
      data[ccy].y10 = {
        value,
        date: today,
        source:
          ccy === 'JPN'
            ? 'MOF Japan jgbcm + TradingView TVC:JP10Y'
            : `TradingView · ${meta.ticker}`
      };
      histories[`${ccy}-y10`] = mergeSeries(histories[`${ccy}-y10`], [point]);
    }
  }
}

// Recompute t10y2y where both exist
for (const ccy of ['JPN', 'FRA', 'AUS', 'CHN']) {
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
  ...(payload.errors || []).filter(
    e => !/Country yields|JPN 10Y FRED|JPN 3M|JPN MOF|JPN 3M FRED/i.test(e)
  ),
  ...errors
];
fs.writeFileSync('data.json', JSON.stringify(payload, null, 2) + '\n');
console.log(
  'country-yields',
  ['JPN', 'FRA', 'AUS', 'CHN']
    .map(c => {
      const n = LEGS.map(l => (histories[`${c}-${l.suffix}`] || []).length);
      return `${c}:[${n.join(',')}]`;
    })
    .join(' ')
);
