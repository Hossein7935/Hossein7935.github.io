import fs from 'node:fs';

/**
 * Fed-Bilanz H.4.1 components (Wednesday level, millions USD → trillions).
 * Matches common breakdown: total, securities, Treasuries, bills, MBS, TGA, reserves.
 */
const SERIES = [
  { fred: 'WALCL', key: 'walcl', label: 'Bilanzsumme', source: 'FRED · WALCL · Total Assets' },
  { fred: 'WSHOSHO', key: 'wshosho', label: 'Wertpapiere insgesamt', source: 'FRED · WSHOSHO · Securities held outright' },
  { fred: 'TREAST', key: 'treast', label: 'US-Staatsanleihen', source: 'FRED · TREAST · Treasury securities' },
  { fred: 'WSHOBL', key: 'wshobl', label: 'Treasury Bills', source: 'FRED · WSHOBL · Treasury bills' },
  { fred: 'WSHOMCB', key: 'wshomcb', label: 'Hypothekenpapiere (MBS)', source: 'FRED · WSHOMCB · Agency MBS' },
  { fred: 'WTREGEN', key: 'wtregen', label: 'TGA Finanzministerium', source: 'FRED · WTREGEN · Treasury General Account' },
  { fred: 'WRESBAL', key: 'wresbal', label: 'Bankreserven', source: 'FRED · WRESBAL · Reserve balances' }
];

const payload = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const histories = payload.histories || {};
const data = payload.data || {};
data.USA = data.USA || {};
const errors = [];

function samplePoints(points, maxPts) {
  if (points.length <= maxPts) return points;
  const sampled = [];
  for (let i = 0; i < maxPts; i++) {
    const idx = Math.round((i * (points.length - 1)) / (maxPts - 1));
    sampled.push(points[idx]);
  }
  const out = [];
  for (const p of sampled) {
    if (!out.length || out.at(-1).period !== p.period) out.push(p);
  }
  return out;
}

async function fetchSeries(s) {
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${s.fred}&cosd=2008-01-01`;
  const r = await fetch(url, {
    headers: { 'User-Agent': 'MacroWatch/1.9 (+https://hossein7935.github.io/)' },
    signal: AbortSignal.timeout(45000),
    cache: 'no-store'
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const text = await r.text();
  if (text.includes('<html') || text.trim().startsWith('<')) {
    throw new Error('HTML/blocked response');
  }
  const points = [];
  for (const line of text.trim().split(/\r?\n/).slice(1)) {
    const [date, val] = line.split(',');
    if (val && val !== '.' && Number.isFinite(Number(val))) {
      const trillions = Number(val) / 1e6;
      points.push({
        period: date.slice(0, 10),
        value: Math.round(trillions * 1000) / 1000
      });
    }
  }
  if (points.length < 20) throw new Error(`only ${points.length} points`);
  const sampled = samplePoints(points, 800);
  const histKey = 'USA-' + s.key;
  histories[histKey] = sampled;
  const last = sampled.at(-1);
  data.USA[s.key] = {
    value: last.value,
    date: last.period,
    unit: 'T$',
    source: s.source
  };
  console.log(
    s.fred + ':',
    sampled.length,
    'pts',
    sampled[0]?.period,
    '→',
    last.period,
    last.value,
    'T$'
  );
}

for (const s of SERIES) {
  try {
    await fetchSeries(s);
  } catch (e) {
    errors.push(`${s.fred}: ${e.message}`);
    console.error(s.fred + ':', e.message);
  }
}

payload.histories = histories;
payload.data = data;
payload.updatedAt = new Date().toISOString();
payload.errors = [
  ...(payload.errors || []).filter(
    (e) => !/WALCL|WSHOSHO|TREAST|WSHOBL|WSHOMCB|WTREGEN|WRESBAL|Fed.?Bilanz|walcl|wshosho|treast|wshobl|wshomcb|wtregen/i.test(String(e))
  ),
  ...errors
];
fs.writeFileSync('data.json', JSON.stringify(payload));
if (errors.length) {
  console.warn('Fed-Bilanz partial errors:', errors.length);
} else {
  console.log('Fed-Bilanz H.4.1 complete');
}
