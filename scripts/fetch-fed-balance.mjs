import fs from 'node:fs';

/**
 * Fed-Bilanz (Total Assets) — FRED WALCL
 * Weekly, millions of USD → stored as trillions for display.
 * Long history from 2008 (crisis expansion visible) with dense recent sample.
 */

const payload = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const histories = payload.histories || {};
const data = payload.data || {};
const errors = [];

try {
  const url = 'https://fred.stlouisfed.org/graph/fredgraph.csv?id=WALCL&cosd=2008-01-01';
  const r = await fetch(url, {
    headers: { 'User-Agent': 'MacroWatch/1.9 (+https://hossein7935.github.io/)' },
    signal: AbortSignal.timeout(45000),
    cache: 'no-store'
  });
  if (!r.ok) throw new Error(`FRED WALCL HTTP ${r.status}`);
  const text = await r.text();
  if (text.includes('<html') || text.trim().startsWith('<')) {
    throw new Error('FRED WALCL blocked or HTML response');
  }

  const points = [];
  for (const line of text.trim().split(/\r?\n/).slice(1)) {
    const [date, val] = line.split(',');
    if (val && val !== '.' && Number.isFinite(Number(val))) {
      // millions → trillions
      const trillions = Number(val) / 1e6;
      points.push({
        period: date.slice(0, 10),
        value: Math.round(trillions * 1000) / 1000
      });
    }
  }
  if (points.length < 50) throw new Error(`Only ${points.length} WALCL points`);

  // Keep enough history for enlarge dialog (max ~800 pts, denser near end)
  const maxPts = 800;
  let sampled;
  if (points.length <= maxPts) {
    sampled = points;
  } else {
    sampled = [];
    for (let i = 0; i < maxPts; i++) {
      const idx = Math.round((i * (points.length - 1)) / (maxPts - 1));
      sampled.push(points[idx]);
    }
    const out = [];
    for (const p of sampled) {
      if (!out.length || out.at(-1).period !== p.period) out.push(p);
    }
    sampled = out;
  }

  histories['USA-walcl'] = sampled;
  const last = sampled.at(-1);
  data.USA = data.USA || {};
  data.USA.walcl = {
    value: last.value,
    date: last.period,
    unit: 'T$',
    source: 'FRED · WALCL · Fed Total Assets (Wochenmittel)'
  };

  console.log(
    'WALCL:',
    sampled.length,
    'pts, first',
    sampled[0]?.period,
    'last',
    last.period,
    last.value,
    'T$'
  );
} catch (e) {
  errors.push(`WALCL: ${e.message}`);
  console.error(e.message);
}

payload.histories = histories;
payload.data = data;
payload.updatedAt = new Date().toISOString();
payload.errors = [
  ...(payload.errors || []).filter((e) => !/WALCL|walcl|Fed.?Bilanz/i.test(String(e))),
  ...errors
];
fs.writeFileSync('data.json', JSON.stringify(payload, null, 2) + '\n');
