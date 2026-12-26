import fs from 'node:fs';

/**
 * Official US Treasury maturity wall.
 * MSPD Table 3 Marketable: outstanding principal by CUSIP and maturity date.
 * Amounts are published in USD millions; output is aggregated to USD billions.
 */

const BASE = 'https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/debt/mspd/mspd_table_3_market';
const UA = { 'User-Agent': 'MacroWatch/1.0 (+https://hossein7935.github.io/)', Accept: 'application/json' };

async function api(url) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(60000), cache: 'no-store' });
  if (!r.ok) throw new Error('Treasury Fiscal Data HTTP ' + r.status);
  const j = await r.json();
  if (!j || !Array.isArray(j.data)) throw new Error('Treasury API: ungültige Antwort');
  return j;
}
const iso = d => d.toISOString().slice(0, 10);
const parseNum = v => {
  if (v == null || v === '' || v === 'null') return 0;
  // Fiscal Data may serialize currency fields as strings such as "$48,923".
  // Strip currency symbols and grouping separators before numeric conversion.
  const raw = String(v).trim();
  const negative = /^\\(.*\\)$/.test(raw);
  const cleaned = raw.replace(/[,$\\s]/g, '').replace(/^\\((.*)\\)$/, '$1');
  const n = Number(cleaned);
  return Number.isFinite(n) ? (negative ? -n : n) : 0;
};
const round = (v, n=3) => Math.round(v * 10 ** n) / 10 ** n;
const fmt = d => d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });

const payload = JSON.parse(fs.readFileSync('data.json', 'utf8'));
payload.data = payload.data || {};
payload.data.USA = payload.data.USA || {};
payload.errors = Array.isArray(payload.errors) ? payload.errors.filter(e => !String(e).startsWith('USA Treasury maturities:')) : [];

try {
  const latestUrl = BASE + '?fields=record_date&sort=-record_date&page%5Bsize%5D=1';
  const latest = await api(latestUrl);
  const recordDate = latest.data[0] && latest.data[0].record_date;
  if (!recordDate) throw new Error('Letztes MSPD-Datum fehlt');

  const today = new Date();
  const start = iso(today);
  const endDate = new Date(Date.UTC(today.getUTCFullYear() + 1, today.getUTCMonth() + 1, 0));
  const end = iso(endDate);
  const fields = 'record_date,maturity_date,security_class1_desc,security_class2_desc,series_cd,outstanding_amt,inflation_adj_amt';
  const filter = 'record_date:eq:' + recordDate + ',maturity_date:gte:' + start + ',maturity_date:lte:' + end;
  const url = BASE + '?fields=' + encodeURIComponent(fields) +
    '&filter=' + encodeURIComponent(filter) + '&sort=maturity_date&page%5Bsize%5D=10000&page%5Bnumber%5D=1';
  const result = await api(url);
  const rows = result.data.filter(x =>
    x.maturity_date && /^\d{4}-\d{2}-\d{2}$/.test(x.maturity_date) &&
    x.maturity_date >= start && x.maturity_date <= end &&
    parseNum(x.outstanding_amt) > 0 &&
    !/total/i.test(String(x.security_class1_desc || '') + ' ' + String(x.security_class2_desc || ''))
  );
  if (!rows.length) throw new Error('Keine fälligen marktfähigen Wertpapiere gefunden');
  if (result.meta && Number(result.meta['total-pages']) > 1) throw new Error('Treasury API: mehr als 10.000 Datensätze – Pagination nötig');

  const weekMap = new Map();
  const monthMap = new Map();
  for (const row of rows) {
    const amountBn = parseNum(row.outstanding_amt) / 1000;
    const d = new Date(row.maturity_date + 'T00:00:00Z');
    const monday = new Date(d);
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    const week = iso(monday);
    const month = row.maturity_date.slice(0, 7);
    weekMap.set(week, (weekMap.get(week) || 0) + amountBn);
    monthMap.set(month, (monthMap.get(month) || 0) + amountBn);
  }

  const weeks = [];
  const weekStart = new Date(today);
  weekStart.setUTCHours(0,0,0,0);
  weekStart.setUTCDate(weekStart.getUTCDate() - ((weekStart.getUTCDay() + 6) % 7));
  for (let i=0; i<13; i++) {
    const d = new Date(weekStart);
    d.setUTCDate(d.getUTCDate() + i*7);
    const key = iso(d);
    weeks.push({ period: key, label: fmt(d), value: round(weekMap.get(key) || 0, 3) });
  }

  const months = [];
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  for (let i=0; i<12; i++) {
    const d = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth()+i, 1));
    const key = keyMonth(d);
    months.push({ period: key, label: d.toLocaleDateString('de-DE', { month: 'short', year: '2-digit', timeZone: 'UTC' }), value: round(monthMap.get(key) || 0, 3) });
  }

  function keyMonth(d) { return d.toISOString().slice(0,7); }
  // Long history: monthly redemptions of marketable Treasury securities since 2001.
  // MSPD is monthly; current_month_redeemed_amt is monthly activity, not a pure maturity-only measure.
  let historicalRedemptions = [];
  let historyAsOf = recordDate;
  try {
    const historyFields = 'record_date,security_type_desc,current_month_redeemed_amt';
    const historyFilter = 'record_date:gte:2001-01-31,record_date:lte:' + recordDate + ',security_type_desc:eq:Marketable';
    const historyBase = 'https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/debt/mspd/mspd_table_3' + '?fields=' + encodeURIComponent(historyFields) +
      '&filter=' + encodeURIComponent(historyFilter) + '&sort=record_date&page%5Bsize%5D=10000';
    const firstHistoryPage = await api(historyBase + '&page%5Bnumber%5D=1');
    const pageCount = Math.max(1, Number(firstHistoryPage.meta && firstHistoryPage.meta['total-pages']) || 1);
    if (pageCount > 100) throw new Error('Historische MSPD-Daten überschreiten 100 API-Seiten');
    const historyMap = new Map();
    for (let page=1; page<=pageCount; page++) {
      const resultPage = page===1 ? firstHistoryPage : await api(historyBase + '&page%5Bnumber%5D=' + page);
      for (const row of resultPage.data) {
        if (!row.record_date || !/^\d{4}-\d{2}-\d{2}$/.test(row.record_date)) continue;
        if (!/marketable/i.test(String(row.security_type_desc || ''))) continue;
        const amount = parseNum(row.current_month_redeemed_amt) / 1000;
        if (amount <= 0) continue;
        const monthKey = row.record_date.slice(0,7);
        historyMap.set(monthKey, (historyMap.get(monthKey) || 0) + amount);
      }
    }
    const first = new Date(Date.UTC(2001,0,1));
    const last = new Date(Date.UTC(Number(recordDate.slice(0,4)), Number(recordDate.slice(5,7))-1, 1));
    for (let d=new Date(first); d<=last; d.setUTCMonth(d.getUTCMonth()+1)) {
      const key = d.toISOString().slice(0,7);
      historicalRedemptions.push({ period:key, label:key, value:round(historyMap.get(key)||0,3) });
    }
    console.log('Treasury historical redemptions:', historicalRedemptions.length, 'months since 2001');
  } catch (historyError) {
    console.warn('Treasury historical redemptions unavailable:', historyError.message);
    historicalRedemptions = Array.isArray(payload.data.USA.treasuryMaturities && payload.data.USA.treasuryMaturities.history)
      ? payload.data.USA.treasuryMaturities.history : [];
  }

  const total12m = round(months.reduce((s,p)=>s+p.value,0), 3);
  const weeklyTotal = round(weeks.reduce((s,p)=>s+p.value,0), 3);
  const updatedAt = new Date().toISOString();
  payload.data.USA.treasuryMaturities = {
    asOf: recordDate,
    updatedAt,
    currency: 'USD billions',
    weekly: weeks,
    monthly: months,
    history: historicalRedemptions,
    historySource: 'U.S. Treasury MSPD Table 3 Marketable · Current Month Redeemed Amount',
    historyAsOf,
    totals: { next13Weeks: weeklyTotal, next12Months: total12m },
    count: rows.length,
    source: 'U.S. Treasury Fiscal Data · MSPD Table 3 Marketable · Outstanding Amount'
  };
  console.log('Treasury maturity wall:', recordDate, rows.length, 'securities, next 12m', total12m, 'bn USD');
} catch (e) {
  payload.errors.push('USA Treasury maturities: ' + e.message);
  console.warn('USA Treasury maturities:', e.message);
}

fs.writeFileSync('data.json', JSON.stringify(payload));
