import fs from 'node:fs';

/**
 * Central-bank total-assets history for overview heatmap.
 * Stores monthly % change (and level) so the UI can paint green→yellow→red.
 *
 * Sources (FRED):
 *  - Fed: WALCL (weekly → month-end)
 *  - ECB: ECBASSETSW (weekly → month-end)
 *  - BoJ: JPNASSETS (monthly)
 *  - BoE: best-effort from BoE weekly report pages (accumulates in data.json)
 */

const payload = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const errors = [];

const SERIES = [
  { id: 'fed', fred: 'WALCL', name: 'Fed (USA)', unit: 'Mio USD', freq: 'W' },
  { id: 'ecb', fred: 'ECBASSETSW', name: 'EZB (Euro)', unit: 'Mio EUR', freq: 'W' },
  { id: 'boj', fred: 'JPNASSETS', name: 'BoJ (Japan)', unit: '100 Mio JPY', freq: 'M' },
  { id: 'boe', fred: null, name: 'BoE (UK)', unit: 'Mio GBP', freq: 'W' }
];

async function fredCsv(seriesId, cosd = '2015-01-01') {
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${seriesId}&cosd=${cosd}`;
  const r = await fetch(url, {
    headers: { 'User-Agent': 'MacroWatch/1.9 (+https://hossein7935.github.io/)' },
    signal: AbortSignal.timeout(45000),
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

/** Keep last observation per YYYY-MM */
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

async function fetchBoeWeekly() {
  // Accumulate BoE levels from recent weekly report pages (public HTML).
  // We keep prior points in data.json and only append newer ones.
  const prev = payload.heatmap?.cb?.rows?.find((r) => r.id === 'boe')?.months || [];
  const byMonth = new Map(prev.map((m) => [m.month, m]));

  const now = new Date();
  const attempts = [];
  // Try last ~18 months of mid-month Wednesdays (report dates vary)
  for (let back = 0; back < 80; back++) {
    const d = new Date(now.getTime() - back * 7 * 86400000);
    const y = d.getUTCFullYear();
    const months = ['january','february','march','april','may','june','july','august','september','october','november','december'];
    const mon = months[d.getUTCMonth()];
    const day = d.getUTCDate();
    // BoE URLs use e.g. 17-december-2026
    attempts.push(`${day}-${mon}-${y}`);
  }

  let got = 0;
  for (const slug of attempts.slice(0, 24)) {
    try {
      const url = `https://www.bankofengland.co.uk/weekly-report/${slug.split('-').pop()}/${slug}`;
      // Correct pattern: /weekly-report/2026/17-december-2026
      const parts = slug.split('-');
      const year = parts[parts.length - 1];
      const url2 = `https://www.bankofengland.co.uk/weekly-report/${year}/${slug}`;
      const r = await fetch(url2, {
        headers: { 'User-Agent': 'MacroWatch/1.9 (+https://hossein7935.github.io/)' },
        signal: AbortSignal.timeout(12000),
        cache: 'no-store'
      });
      if (!r.ok) continue;
      const html = await r.text();
      // Sum prominent sterling asset lines when total not published
      const nums = [];
      const re = /Loan to Asset Purchase Facility[\s\S]{0,120}?([0-9]{1,3}(?:,[0-9]{3})+)/i;
      const re2 = /Reserves balances[\s\S]{0,80}?([0-9]{1,3}(?:,[0-9]{3})+)/i;
      const re3 = /Notes in circulation[\s\S]{0,80}?([0-9]{1,3}(?:,[0-9]{3})+)/i;
      for (const rx of [re, re2, re3]) {
        const m = html.match(rx);
        if (m) nums.push(Number(m[1].replace(/,/g, '')));
      }
      if (nums.length < 2) continue;
      const total = nums.reduce((a, b) => a + b, 0);
      // Parse date from slug: 17-december-2026
      const months = { january:0,february:1,march:2,april:3,may:4,june:5,july:6,august:7,september:8,october:9,november:10,december:11 };
      const [dd, mon, yyyy] = slug.split('-');
      const iso = `${yyyy}-${String(months[mon] + 1).padStart(2, '0')}-${String(Number(dd)).padStart(2, '0')}`;
      const month = iso.slice(0, 7);
      byMonth.set(month, { month, period: iso, value: total });
      got++;
      if (got >= 8) break;
    } catch {
      /* try next */
    }
  }

  const monthly = [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month));
  if (monthly.length < 3) throw new Error(`BoE only ${monthly.length} months`);
  return withPct(monthly);
}

const rows = [];

for (const s of SERIES) {
  try {
    let months;
    if (s.fred) {
      const pts = await fredCsv(s.fred);
      months = withPct(toMonthly(pts));
    } else {
      months = await fetchBoeWeekly();
    }
    // Keep from 2018 for display density
    months = months.filter((m) => m.month >= '2018-01');
    const last = months.at(-1);
    rows.push({
      id: s.id,
      name: s.name,
      unit: s.unit,
      source: s.fred ? `FRED ${s.fred}` : 'BoE Weekly Report (Summe Hauptpositionen)',
      last: last ? { period: last.period, value: last.value, pct: last.pct } : null,
      months
    });
    console.log(s.id, months.length, 'months, last', last?.month, last?.pct, '%');
  } catch (e) {
    errors.push(`${s.id}: ${e.message}`);
    console.error(s.id, e.message);
  }
}

payload.heatmap = payload.heatmap || {};
payload.heatmap.cb = {
  updatedAt: new Date().toISOString(),
  note: 'Farbe = monatl. %-Änderung der Zentralbank-Bilanz (rot = Ausweitung, grün = Schrumpfung)',
  rows
};
payload.updatedAt = new Date().toISOString();
payload.errors = [
  ...(payload.errors || []).filter((e) => !/heatmap|WALCL|ECBASSETSW|JPNASSETS|BoE|cb-heatmap/i.test(String(e))),
  ...errors
];
fs.writeFileSync('data.json', JSON.stringify(payload));
console.log('cb-heatmap rows', rows.length, 'errors', errors.length);
