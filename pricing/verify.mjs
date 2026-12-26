// Run on demand. Four Gold-API history queries, none from end users.
import { exchange, history, latest } from './providers.mjs';
import { monthly } from './worker.mjs';

// Gold: arithmetic means of 12 World Bank monthly USD/troy oz figures via
// https://datahub.io/core/gold-prices (monthly.csv, rounded to nearest dollar).
// FX: World Bank indicator PA.NUS.FCRF, IND and ARE, local units per USD.
const references = [
  [1995, 384.17, 32.42707667, 3.671],
  [2005, 444.83, 44.099975, 3.6725],
  [2015, 1160.75, 64.15194446, 3.6725],
  [2024, 2387.58, 83.66928158, 3.6725],
];
const key = process.env.GOLD_API_KEY;
const results = [];
function compare(year, series, rows, reference, limit) {
  const values = Object.values(rows).map(q => q[series]).filter(Number.isFinite);
  const mean = values.reduce((n,x)=>n+x,0)/values.length;
  const deviation = 100 * Math.abs(mean/reference-1);
  const complete = Array.from({length:12},(_,i) => {
    const month = year+'-'+String(i+1).padStart(2,'0');
    return Object.entries(rows).filter(([d,q])=>d.startsWith(month) && q[series]).length >= 12;
  }).every(Boolean);
  const pass = complete && deviation <= limit;
  results.push({ year, series, count: values.length, mean: mean.toFixed(4),
    reference, difference: deviation.toFixed(3)+'%', pass });
  if (!pass) process.exitCode = 1;
}
console.log('Spot', await latest(Date.now()));
for (const [year, benchmark, inr, aed] of references) {
  const first = year+'-01-01', last = year+'-12-31';
  const rates = await exchange(first,last);
  compare(year,'INR',rates,inr,1);
  compare(year,'AED',rates,aed,1);
  if (!key) continue;
  const rows = await history(key,first,last);
  compare(year,'oz',rows,benchmark,3);
  for (const currency of ['USD','INR','AED']) {
    const months = Array.from({length:12},(_,i) =>
      monthly(rows, year+'-'+String(i+1).padStart(2,'0'),year+1+'-01-01'));
    const count = months.filter(q=>q && (currency==='USD'||q[currency])).length;
    console.log(year,currency,count,'usable months');
    months.forEach((q,i) => {
      if (q && (currency==='USD'||q[currency])) return;
      const period = year+'-'+String(i+1).padStart(2,'0');
      console.warn('Insufficient observations:', period, currency);
      // December 1995 has only nine paired AED observations. Treat new gaps as regressions.
      if (period !== '1995-12' || currency !== 'AED') process.exitCode = 1;
    });
  }
}
console.table(results);
if (!key) {
  console.error('Incomplete: no GOLD_API_KEY. Historical gold not checked.');
  process.exitCode = 2;
}
