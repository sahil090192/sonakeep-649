import { DAY, date, validDate, latest, history } from './providers.mjs';

// Keep the previous provider's cache isolated, even if the KV namespace is reused.
const prefix = 'xau-v2:';
const yearKey = day => prefix + day.slice(0, 4);
async function archive(store, key, first, last) {
  const days = await history(key, first, last);
  const years = {};
  for (const [day, quote] of Object.entries(days)) {
    (years[yearKey(day)] ??= {})[day] = quote;
  }
  for (const [id, rows] of Object.entries(years)) {
    const existing = await store.get(id, 'json');
    await store.put(id, JSON.stringify({ ...existing, ...rows }));
  }
}

async function backfill(env, now) {
  const store = env.PRICES;
  const yesterday = Date.parse(date(now)) - DAY;
  if (new Date(now).getUTCHours() === 1) {
    return archive(store, env.GOLD_API_KEY, date(yesterday - 6*DAY), date(yesterday));
  }
  if (!validDate(env.HISTORY_START)) throw Error('Set the verified history start');
  const end = Number(await store.get(prefix+'cursor') || yesterday);
  if (end < Date.parse(env.HISTORY_START)) return;
  const first = [date(end).slice(0,4)+'-01-01', env.HISTORY_START].sort().pop();
  await archive(store, env.GOLD_API_KEY, first, date(end));
  await store.put(prefix+'cursor', String(Date.parse(first) - DAY));
}

async function snapshot(store, now) {
  const quote = await latest(now);
  const prior = await store.get(prefix+'latest', 'json');
  if (!prior || quote.timestamp >= prior.timestamp)
    await store.put(prefix+'latest', JSON.stringify(quote));
}

// Average daily local prices, not the product of two monthly averages.
// Effective FX converts a metal estimate. Receipts use arithmetic mean FX.
export function monthly(rows, month, today) {
  const sample = Object.entries(rows ?? {}).filter(([d]) => d.startsWith(month+'-') && d < today)
    .map(([,q]) => q);
  if (sample.length < 12) return;
  const total = sample.reduce((n,q) => n+q.oz, 0);
  const quote = { timestamp: Date.parse(month+'-01'), oz: total/sample.length, receiptFx: {} };
  for (const c of ['INR','AED']) {
    const paired = sample.filter(q => q[c]);
    if (paired.length < 12) continue;
    const localMean = paired.reduce((n,q) => n + q.oz*q[c], 0)/paired.length;
    quote[c] = localMean/quote.oz;
    quote.receiptFx[c] = paired.reduce((n,q) => n + q[c], 0)/paired.length;
  }
  return quote;
}

export default {
  async scheduled(event, env) {
    const now = event.scheduledTime;
    const jobs = [snapshot(env.PRICES, now)];
    if (env.GOLD_API_KEY && new Date(now).getUTCMinutes() === 15)
      jobs.push(backfill(env, now));
    const results = await Promise.allSettled(jobs);
    for (const result of results) if (result.status === 'rejected') throw result.reason;
  },
  async fetch(request, env) {
    const { pathname, search } = new URL(request.url);
    const key = pathname.slice(1);
    const month = /^month[/]\d{4}-\d{2}$/.test(key) && validDate(key.slice(6)+'-01');
    if (request.method !== 'GET' || search || (key !== 'latest' && !month && !validDate(key)))
      return new Response(null, { status: 400 });
    const now = Date.now();
    const today = date(now);
    const store = env.PRICES;
    const read = day => store.get(yearKey(day), 'json');
    const day = month ? key.slice(6)+'-01' : key;
    const live = key === 'latest';
    if (!live && (!env.GOLD_API_KEY || !validDate(env.HISTORY_START) || day >= today ||
        day < env.HISTORY_START)) return new Response(null, { status: 404 });
    const quote = live ? await store.get(prefix+'latest', 'json') :
      month ? monthly(await read(day), day.slice(0,7), today) : (await read(day))?.[day];
    if (!quote) return new Response(null, { status: 404 });
    const expires = live ? quote.timestamp + 4*DAY : now + (month ? 3600000 : 30*DAY);
    if (expires <= now) return new Response(null, { status: 410 });
    const priorDay = date(quote.timestamp - DAY);
    const previous = live && env.GOLD_API_KEY && priorDay >= env.HISTORY_START
      ? (await read(priorDay))?.[priorDay] : undefined;
    return Response.json({ quote, previous, expires }, { headers: { 'Cache-Control': 'private, max-age=300' } });
  },
};
