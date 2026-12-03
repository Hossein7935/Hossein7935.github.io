import fs from 'node:fs';

/**
 * Monthly/quarterly CPI → YoY charts (FRED + TradingView snapshot).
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

const UA = 'MacroWatch/1.8 (+https://hossein7935.github.io/)';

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

async function tvSnapshot(tickers) {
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
    signal: AbortSignal.timeout(30000),
    cache: 'no-store'
  });
  if (!r.ok) throw new Error(`TV HTTP ${r.status}`);
  const j = await r.json();
  for (const ticker of tickers) {
    const row = (j.data || []).find(x => x.s === ticker);
    const v = row?.d?.[0];
    if (v != null && Number.isFinite(Number(v))) {
      return {
        period: new Date().toISOString().slice(0, 7),
        value: Math.round(Number(v) * 100) / 100,
        source: `TradingView · ${ticker}`
      };
    }
  }
  throw new Error('TV no value');
}

const payload = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const histories = payload.histories || {};
const data = payload.data || {};
const errors = [];

function mergeHist(prev, next) {
  const map = new Map();
  for (const p of prev || []) {
    if (p?.period != null && Number.isFinite(Number(p.value)))
      map.set(String(p.period).slice(0, 7), {
        value: Number(p.value),
        interp: !!p.interp
      });
  }
  for (const p of next || []) {
    if (p?.period != null && Number.isFinite(Number(p.value)))
      map.set(String(p.period).slice(0, 7), {
        value: Number(p.value),
        interp: !!p.interp
      });
  }
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([period, o]) => ({
      period,
      value: Math.round(o.value * 100) / 100,
      ...(o.interp ? { interp: true } : {})
    }));
}

/** Prefer YYYY-MM over yearly YYYY for "current" */
function bestCurrent(hist) {
  if (!hist || !hist.length) return null;
  const monthly = hist.filter(p => String(p.period).length >= 7);
  if (monthly.length) return monthly[monthly.length - 1];
  return hist[hist.length - 1];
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
  // drop pure year points that sit after monthly (IMF pollution)
  const merged = mergeHist(prev, yoy).filter(p => {
    if (String(p.period).length === 4) {
      // keep annual only if no monthly in that year
      const hasM = yoy.some(x => String(x.period).startsWith(p.period + '-'));
      return !hasM;
    }
    return true;
  });
  if (!merged.length && prev.length) {
    histories[`${id}-inflation`] = prev;
  } else if (!merged.length) {
    throw new Error('keine YoY-Punkte');
  } else {
    histories[`${id}-inflation`] = merged.slice(-120);
  }
  const last = bestCurrent(histories[`${id}-inflation`]);
  if (last) {
    data[id] = data[id] || {};
    data[id].inflation = {
      value: last.value,
      date: last.period,
      source: `FRED · ${seriesId} / fallback YoY`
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
  const n = (histories[`${id}-inflation`] || []).filter(p => String(p.period).length >= 7)
    .length;
  if (n >= 12) continue;
  try {
    await loadCountry(id, sid, MONTHLY_FB[id] || null);
  } catch (e) {
    errors.push(`Inflation-Chart ${id} (Q): ${e.message}`);
  }
}

// Live snapshots (especially Japan)
const TV_INFL = {
  JPN: ['ECONOMICS:JPCPIYY', 'ECONOMICS:JPIRYY'],
  DEU: ['ECONOMICS:DEIRYY'],
  FRA: ['ECONOMICS:FRIRYY'],
  USA: ['ECONOMICS:USIRYY'],
  AUS: ['ECONOMICS:AUIRYY'],
  CHN: ['ECONOMICS:CNIRYY']
};
for (const [id, tickers] of Object.entries(TV_INFL)) {
  try {
    const snap = await tvSnapshot(tickers);
    histories[`${id}-inflation`] = mergeHist(histories[`${id}-inflation`], [
      { period: snap.period, value: snap.value }
    ]);
    // remove pure-year points after we have monthly current
    histories[`${id}-inflation`] = (histories[`${id}-inflation`] || []).filter(
      p => String(p.period).length >= 7 || p.period >= '2020'
    );
    data[id] = data[id] || {};
    data[id].inflation = {
      value: snap.value,
      date: snap.period,
      source: snap.source
    };
    for (let i = errors.length - 1; i >= 0; i--) {
      if (new RegExp(`Inflation-Chart ${id}`, 'i').test(errors[i])) errors.splice(i, 1);
    }
  } catch (e) {
    // only warn if we still have no monthly current
    const last = bestCurrent(histories[`${id}-inflation`]);
    if (!last || String(last.period).length < 7) {
      errors.push(`Inflation-Chart ${id} TV: ${e.message}`);
    }
  }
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
  ids
    .map(id => {
      const h = histories[`${id}-inflation`] || [];
      const last = h.at(-1);
      return `${id}:${h.length}:${last ? last.period + '=' + last.value : '-'}`;
    })
    .join(' ')
);
