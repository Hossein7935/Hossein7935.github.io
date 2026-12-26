import fs from 'node:fs';

/**
 * Central-bank total-assets history for overview heatmap.
 * Fed/ECB/BoJ: FRED full history. BoE: BoE Weekly Report (Wednesdays).
 */

const payload = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const errors = [];

const SERIES = [
  { id: 'fed', fred: 'WALCL', name: 'Fed (USA)', unit: 'Mio USD' },
  { id: 'ecb', fred: 'ECBASSETSW', name: 'EZB (Euro)', unit: 'Mio EUR' },
  { id: 'boj', fred: 'JPNASSETS', name: 'BoJ (Japan)', unit: '100 Mio JPY' },
  { id: 'boe', fred: null, name: 'BoE (UK)', unit: 'Mio GBP' }
];

async function fredCsv(seriesId, cosd = '1998-01-01') {
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${seriesId}&cosd=${cosd}`;
  const r = await fetch(url, {
    headers: { 'User-Agent': 'MacroWatch/1.9 (+https://hossein7935.github.io/)' },
    signal: AbortSignal.timeout(60000),
    cache: 'no-store'
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const text = await r.text();
  if (text.includes('<html') || text.trim().startsWith('<')) throw new Error('HTML blocked');
  const pts = [];
  for (const line of text.trim().split(/\r?\n/).slice(1)) {
    const [date, val] = line.split(',');
    const n = Number(val);
    if (date && Number.isFinite(n)) pts.push({ period: date.slice(0, 10), value: n });
  }
  if (pts.length < 12) throw new Error(`only ${pts.length} pts`);
  return pts;
}

function toMonthly(pts) {
  const map = new Map();
  for (const p of pts) {
    const m = p.period.slice(0, 7);
    map.set(m, p);
  }
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, p]) => ({ month, period: p.period, value: p.value }));
}

function withPct(monthly) {
  const out = [];
  for (let i = 0; i < monthly.length; i++) {
    const cur = monthly[i];
    let pct = null;
    if (i > 0 && monthly[i - 1].value) {
      pct = ((cur.value - monthly[i - 1].value) / Math.abs(monthly[i - 1].value)) * 100;
      pct = Math.round(pct * 100) / 100;
    }
    out.push({ ...cur, pct });
  }
  return out;
}

function wednesdaysBack(years = 8) {
  const out = [];
  const now = new Date();
  // start from most recent Wednesday
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  while (d.getUTCDay() !== 3) d.setUTCDate(d.getUTCDate() - 1);
  const months = ['january','february','march','april','may','june','july','august','september','october','november','december'];
  const limit = years * 52;
  for (let i = 0; i < limit; i++) {
    const y = d.getUTCFullYear();
    const mon = months[d.getUTCMonth()];
    const day = d.getUTCDate();
    const iso = d.toISOString().slice(0, 10);
    out.push({ slug: `${day}-${mon}-${y}`, year: String(y), iso });
    d.setUTCDate(d.getUTCDate() - 7);
  }
  return out;
}

function parseBoeTotal(html) {
  // Sum of major sterling balance-sheet items (proxy for total assets size)
  const labels = [
    /Loan to Asset Purchase Facility/i,
    /Reserves balances/i,
    /Notes in circulation/i,
    /Indexed long-term repo/i,
    /Short-term repo/i,
    /Term Funding Scheme/i
  ];
  const nums = [];
  for (const rx of labels) {
    const m = html.match(new RegExp(rx.source + '[\\s\\S]{0,180}?([0-9]{1,3}(?:,[0-9]{3})+)', 'i'));
    if (m) nums.push(Number(m[1].replace(/,/g, '')));
  }
  if (nums.length < 2) return null;
  return nums.reduce((a, b) => a + b, 0);
}

async function fetchBoeWeekly() {
  const prev = payload.heatmap?.cb?.rows?.find((r) => r.id === 'boe')?.months || [];
  const byMonth = new Map(prev.map((m) => [m.month, m]));

  const dates = wednesdaysBack(10);
  let got = 0;
  let tries = 0;
  for (const { slug, year, iso } of dates) {
    if (got >= 120) break; // enough months for heatmap
    tries++;
    if (tries > 200) break;
    // skip if we already have this month and value
    const month = iso.slice(0, 7);
    if (byMonth.has(month) && byMonth.get(month).value) {
      // still count as coverage; don't re-fetch every week of same month
      continue;
    }
    try {
      const url = `https://www.bankofengland.co.uk/weekly-report/${year}/${slug}`;
      const r = await fetch(url, {
        headers: { 'User-Agent': 'MacroWatch/1.9 (+https://hossein7935.github.io/)' },
        signal: AbortSignal.timeout(12000),
        cache: 'no-store'
      });
      if (!r.ok) continue;
      const html = await r.text();
      if (!/Asset Purchase|Reserves balances/i.test(html)) continue;
      const total = parseBoeTotal(html);
      if (!total || total < 1000) continue;
      byMonth.set(month, { month, period: iso, value: total });
      got++;
      if (got % 10 === 0) console.log('boe months', got, month);
    } catch {
      /* next */
    }
  }

  const monthly = [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month));
  if (monthly.length < 3) throw new Error(`BoE only ${monthly.length} months (tries=${tries})`);
  return withPct(monthly);
}

const rows = [];

for (const s of SERIES) {
  try {
    let months;
    if (s.fred) {
      const pts = await fredCsv(s.fred, '1998-01-01');
      months = withPct(toMonthly(pts));
    } else {
      months = await fetchBoeWeekly();
    }
    const last = months.at(-1);
    rows.push({
      id: s.id,
      name: s.name,
      unit: s.unit,
      source: s.fred ? `FRED ${s.fred}` : 'BoE Weekly Report (Summe Hauptpositionen)',
      last: last ? { period: last.period, value: last.value, pct: last.pct } : null,
      months
    });
    console.log(s.id, months.length, 'months', months[0]?.month, '→', last?.month);
  } catch (e) {
    errors.push(`${s.id}: ${e.message}`);
    console.error(s.id, e.message);
  }
}

payload.heatmap = payload.heatmap || {};
payload.heatmap.cb = {
  updatedAt: new Date().toISOString(),
  note: 'Farbe = monatl. %-Änderung der Zentralbank-Bilanz (rot = Ausweitung, grün = Schrumpfung). BoE = Summe wichtiger Wochenreport-Positionen.',
  rows
};
payload.updatedAt = new Date().toISOString();
payload.errors = [
  ...(payload.errors || []).filter((e) => !/heatmap|WALCL|ECBASSETSW|JPNASSETS|BoE|cb-heatmap/i.test(String(e))),
  ...errors
];
fs.writeFileSync('data.json', JSON.stringify(payload));
console.log('cb-heatmap rows', rows.length, 'errors', errors.length);
