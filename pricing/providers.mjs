export const DAY = 86400000;
export const date = ms => new Date(ms).toISOString().slice(0, 10);
export const positive = x => Number.isFinite(x) && x > 0;
export function validDate(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) && date(Date.parse(s)) === s;
}

async function query(endpoint, params, headers = {}) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams(params);
  const response = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw Error(url.hostname + ' HTTP ' + response.status);
  return response.json();
}

export async function exchange(first, last) {
  const rows = await query('https://api.frankfurter.dev/v2/rates',
    { base: 'USD', quotes: 'INR,AED', from: first, to: last });
  const rates = {};
  for (const r of rows) {
    // Frankfurter may prepend the preceding business day for a holiday.
    // Never carry it forward or attach it to another date.
    if (validDate(r.date) && r.date < first) continue;
    if (!validDate(r.date) || r.date > last || r.base !== 'USD' ||
        !['INR','AED'].includes(r.quote) || !positive(r.rate) || rates[r.date]?.[r.quote])
      throw Error('Invalid or duplicate FX observation');
    (rates[r.date] ??= {})[r.quote] = r.rate;
  }
  if (!Object.keys(rates).length) throw Error('Missing exchange rates');
  return rates;
}

export async function latest(now) {
  const gold = await query('https://api.gold-api.com/price/XAU', {});
  const timestamp = Date.parse(gold.updatedAt);
  if (gold.symbol !== 'XAU' || gold.currency !== 'USD' || !positive(gold.price) ||
      !positive(timestamp) || timestamp > now + 300000 || now - timestamp >= 4 * DAY)
    throw Error('Invalid or stale spot price');
  const day = date(timestamp);
  const fx = await exchange(day, day);
  return { oz: gold.price, timestamp, ...fx[day] };
}

export async function history(key, first, last) {
  if (!key || !validDate(first) || !validDate(last) || first > last || last >= date(Date.now()))
    throw Error('Missing key or invalid archive range');
  const [gold, fx] = await Promise.all([
    query('https://api.gold-api.com/history', {
      symbol: 'XAU', startTimestamp: Date.parse(first)/1000,
      endTimestamp: (Date.parse(last)+DAY)/1000-1, groupBy: 'day', aggregation: 'avg', orderBy: 'asc',
    }, { 'x-api-key': key }),
    exchange(first, last),
  ]);
  const days = {};
  for (const row of gold) {
    // The live history endpoint also returns SQL midnight and decimal strings.
    const day = typeof row.day === 'string' ? row.day.replace(/ 00:00:00$/, '') : null;
    const raw = row.avg_price;
    const oz = typeof raw === 'string' && /^\d+(\.\d+)?$/.test(raw) ? Number(raw) : raw;
    if (!validDate(day) || day < first || day > last || !positive(oz) || days[day])
      throw Error('Invalid or duplicate gold observation');
    days[day] = { timestamp: Date.parse(day), oz, ...fx[day] };
  }
  if (!Object.keys(days).length) throw Error('Missing gold history');
  return days;
}
