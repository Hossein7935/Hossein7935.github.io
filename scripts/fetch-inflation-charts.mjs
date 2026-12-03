import fs from 'node:fs';

/**
 * Monthly/quarterly CPI → YoY charts (FRED + TradingView snapshot for Japan).
 */
const MONTHLY = {
  USA: 'CPIAUCSL',
  DEU: 'DEUCPIALLMINMEI',
  FRA: 'FRACPIALLMINMEI',
  CHN: 'CHNCPIALLMINMEI',
  JPN: 'JPNCPIALLMINMEI'
};
const MONTHLY_FB = {
  DEU: 'CP0000DEM086NEST',
  FRA: 'CP0000FRM086NEST',
  CHN: 'CPALTT01CNM659N',
  JPN: 'CPALTT01JPM659N',
  USA: 'CPIAUCSL'
};
const QUARTERLY = {
  AUS: 'AUSCPIALLQINMEI',
  JPN: 'JPNCPIALLQINMEI'
};

const UA = 'MacroWatch/1.7 (+https://hossein7935.github.io/)';

async function fredCsv(id, start) {
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${start}`;
  const r = await fetch(url, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(45000),
    cache: 'no-store'
  });
  if (!r.ok) throw new Error(`FRED ${id} HTTP ${r.status}`);
  const text = await r.text();
  if (text.includes('<html') || text.includes('</script>')) throw new Error(`FRED ${id} blocked`);
  const rows = [];
  for (const line of text.trim().split(/\r?\n/).slice(1)) {
    const [date, val] = line.split(',');
    if (val && val !== '.' && Number.isFinite(Number(val))) {
      rows.push({ period: date.slice(0, 10), value: Number(val) });
    }
  }
  return rows;
}

function toYoY(indexRows) {
  const sorted = [...indexRows].sort((a, b) => a.period.localeCompare(b.period));
  const byPeriod = new Map(sorted.map(r => [r.period, r.value]));
  const out = [];
  for (const r of sorted) {
    const [y, m] = r.period.split('-').map(Number);
    const prevKeys = [...byPeriod.keys()].filter(k =>
      k.startsWith(`${y - 1}-${String(m).padStart(2, '0')}`)
    );
    let base = prevKeys.length ? byPeriod.get(prevKeys[prevKeys.length - 1]) : null;
    if (!base) {
      const nb = (yy, mm) => {
        if (mm < 1) {
          yy -= 1;
          mm = 12;
        }
        if (mm > 12) {
          yy += 1;
          mm = 1;
        }
        const k = [...byPeriod.keys()].filter(x =>
          x.startsWith(`${yy}-${String(mm).padStart(2, '0')}`)
        );
        return k.length ? byPeriod.get(k[k.length - 1]) : null;
      };
      const a = nb(y - 1, m - 1);
      const c = nb(y - 1, m + 1);
      if (a && c) {
        base = Math.sqrt(a * c);
        r.__interp = true;
      }
    }
    if (!base) continue;
    const yoy = (r.value / base - 1) * 100;
    out.push({
      period: r.period.slice(0, 7),
      value: Math.round(yoy * 100) / 100,
      ...(r.__interp ? { interp: true } : {})
    });
  }
  const map = new Map();
  for (const p of out) map.set(p.period, p);
  return [...map.values()];
}

function looksLikeYoY(rows) {
  if (rows.length < 4) return false;
  const vals = rows.slice(-12).map(r => Math.abs(r.value));
  return Math.max(...vals) < 30;
}

async function tvInflationSnapshot(ticker) {
  const r = await fetch('https://scanner.tradingview.com/global/scan', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': UA
    },
    body: JSON.stringify({
      symbols: { tickers: [ticker], query: { types: [] } },
      columns: ['close', 'description']
    }),
    signal: AbortSignal.timeout(30000),
    cache: 'no-store'
  });
  if (!r.ok) throw new Error(`TV HTTP ${r.status}`);
  const j = await r.json();
  const row = (j.data || []).find(x => x.s === ticker) || (j.data || [])[0];
  const v = row?.d?.[0];
  if (v == null || !Number.isFinite(Number(v))) throw new Error('TV no value');
  return {
    period: new Date().toISOString().slice(0, 7),
    value: Math.round(Number(v) * 100) / 100
  };
}

const payload = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const histories = payload.histories || {};
const data = payload.data || {};
const errors = [];

function mergeHist(prev, next) {
  const map = new Map();
  for (const p of prev || []) {
    if (p?.period != null && Number.isFinite(Number(p.value)))
      map.set(String(p.period).slice(0, 7), Number(p.value));
  }
  for (const p of next || []) {
    if (p?.period != null && Number.isFinite(Number(p.value)))
      map.set(String(p.period).slice(0, 7), Number(p.value));
  }
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([period, value]) => ({ period, value: Math.round(value * 100) / 100 }));
}

async function loadCountry(id, seriesId, fallbackId) {
  const prev = histories[`${id}-inflation`] || [];
  let yoy = [];
  try {
    let rows = await fredCsv(seriesId, '2015-01-01');
    if (looksLikeYoY(rows)) {
      yoy = rows.map(r => ({
        period: r.period.slice(0, 7),
        value: Math.round(r.value * 100) / 100
      }));
    } else {
      yoy = toYoY(rows);
    }
  } catch (e) {
    /* try fallback */
  }
  if (yoy.length < 8 && fallbackId) {
    try {
      const fb = await fredCsv(fallbackId, '2015-01-01');
      const alt = looksLikeYoY(fb)
        ? fb.map(r => ({
            period: r.period.slice(0, 7),
            value: Math.round(r.value * 100) / 100
          }))
        : toYoY(fb);
      if (alt.length > yoy.length) yoy = alt;
    } catch {
      /* keep */
    }
  }
  yoy = yoy.filter(p => p.period >= '2018-01');
  if (!yoy.length && prev.length) yoy = prev;
  if (!yoy.length) throw new Error('keine YoY-Punkte');
  histories[`${id}-inflation`] = mergeHist(prev, yoy).slice(-120);
  const last = histories[`${id}-inflation`].at(-1);
  if (last && data[id]) {
    data[id].inflation = {
      ...(data[id].inflation || {}),
      value: last.value,
      date: last.period,
      source: (data[id].inflation && data[id].inflation.source) || `FRED · ${seriesId} YoY`
    };
  }
}

for (const [id, sid] of Object.entries(MONTHLY)) {
  try {
    await loadCountry(id, sid, MONTHLY_FB[id]);
  } catch (e) {
    errors.push(`Inflation-Chart ${id}: ${e.message}`);
  }
}
for (const [id, sid] of Object.entries(QUARTERLY)) {
  const n = (histories[`${id}-inflation`] || []).length;
  if (n >= 12) continue;
  try {
    await loadCountry(id, sid, MONTHLY_FB[id] || null);
  } catch (e) {
    errors.push(`Inflation-Chart ${id} (Q): ${e.message}`);
  }
}

try {
  const snap = await tvInflationSnapshot('ECONOMICS:JPCPIYY');
  histories['JPN-inflation'] = mergeHist(histories['JPN-inflation'], [snap]);
  data.JPN = data.JPN || {};
  data.JPN.inflation = {
    value: snap.value,
    date: snap.period,
    source: 'TradingView · ECONOMICS:JPCPIYY (Japan Inflation Rate YoY)'
  };
  if ((histories['JPN-inflation'] || []).length) {
    for (let i = errors.length - 1; i >= 0; i--) {
      if (/Inflation-Chart JPN/i.test(errors[i])) errors.splice(i, 1);
    }
  }
} catch (e) {
  errors.push(`Inflation-Chart JPN TV: ${e.message}`);
}

payload.histories = histories;
payload.data = data;
payload.updatedAt = new Date().toISOString();
payload.errors = [
  ...(payload.errors || []).filter(e => !/Inflation-Chart/i.test(e)),
  ...errors
];
fs.writeFileSync('data.json', JSON.stringify(payload, null, 2) + '\n');
const ids = [...new Set([...Object.keys(MONTHLY), ...Object.keys(QUARTERLY)])];
console.log(
  'inflation-charts',
  ids.map(id => `${id}:${(histories[`${id}-inflation`] || []).length}`).join(' ')
);
