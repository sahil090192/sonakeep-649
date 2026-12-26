// Only the scheduled handler can contact the paid provider.
const DAY = 86400000;
const date = ms => new Date(ms).toISOString().slice(0, 10);
const positive = x => Number.isFinite(x) && x > 0;
export function validDate(s) {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && date(Date.parse(s)) === s;
}
export function normalize(r, timestamp) {
  const oz = r?.USDXAU ?? 1 / r?.XAU;
  if (![oz, r?.INR, r?.AED, timestamp].every(positive) ||
      (r.XAU !== undefined && (!positive(r.XAU) || Math.abs(oz * r.XAU - 1) > .001))) {
    throw Error('Invalid or inconsistent market observation');
  }
  return { oz, INR: r.INR, AED: r.AED, timestamp };
}
async function provider(env, path, params = {}) {
  const url = new URL('https://api.metalpriceapi.com/v1/' + path);
  url.search = new URLSearchParams({ base: 'USD', currencies: 'XAU,INR,AED', ...params });
  const res = await fetch(url, { headers: { 'X-API-KEY': env.METAL_KEY },
    redirect: 'error', signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw Error('Provider HTTP ' + res.status);
  const data = await res.json();
  if (data.success !== true || data.base !== 'USD' || !data.rates) throw Error('Provider rejected query');
  return data;
}
async function archive(env, first, last) {
  const data = await provider(env, 'timeframe', { start_date: first, end_date: last });
  if (data.start_date !== first || data.end_date !== last) throw Error('Wrong range');
  const years = {};
  for (const [day, rates] of Object.entries(data.rates)) {
    if (!validDate(day) || day < first || day > last) throw Error('Wrong historical day');
    const year = day.slice(0,4);
    (years[year] ??= {})[day] = normalize(rates, Date.parse(day) + DAY - 1000);
  }
  if (!Object.keys(years).length) throw Error('Empty history');
  for (const [year, rows] of Object.entries(years)) {
    const key = 'year:' + year;
    const existing = await env.PRICES.get(key, 'json');
    await env.PRICES.put(key, JSON.stringify({ ...existing, ...rows }));
  }
}
// Explicit operational attestation. Never infer permission from a paid API response.
function licensed(env) {
  return env.RIGHTS_APPROVED === 'yes' && validDate(env.HISTORY_START)
    && validDate(env.RIGHTS_UNTIL) && date(Date.now()) < env.RIGHTS_UNTIL;
}
export default {
  async scheduled(event, env) {
    if (!licensed(env)) throw Error('Pricing rights not confirmed');
    const now = event.scheduledTime;
    const data = await provider(env, 'latest');
    const latest = normalize(data.rates, data.timestamp * 1000);
    if (latest.timestamp > now + 300000 || now - latest.timestamp > 4 * DAY) throw Error('Invalid quote age');
    const prior = await env.PRICES.get('latest', 'json');
    if (!prior || latest.timestamp > prior.timestamp) await env.PRICES.put('latest', JSON.stringify(latest));
    // 01:15 UTC: reconcile a rolling week including any missed jobs.
    if (new Date(now).getUTCHours() === 1) {
      await archive(env, date(now - 7 * DAY), date(now - DAY));
    }
    // One bounded backfill per hour, advancing only after a validated write.
    const floor = Date.parse(env.HISTORY_START);
    if (new Date(now).getUTCHours() !== 1 && Number.isFinite(floor)) {
      const end = Number(await env.PRICES.get('cursor') || Date.parse(date(now)) - DAY);
      if (end >= floor) {
        const start = Math.max(floor, end - 364 * DAY);
        await archive(env, date(start), date(end));
        await env.PRICES.put('cursor', String(start - DAY));
      }
    }
  },
  async fetch(request, env) {
    if (!licensed(env)) return new Response(null, { status: 403 });
    const { pathname, search } = new URL(request.url);
    const key = pathname.slice(1);
    const monthly = /^month[/]\d{4}-\d{2}$/.test(key) && validDate(key.slice(6) + '-01');
    if (request.method !== 'GET' || search || (key !== 'latest' && !monthly && !validDate(key))) {
      return new Response(null, { status: 400 });
    }
    const read = async day => (await env.PRICES.get('year:' + day.slice(0,4), 'json'))?.[day];
    if (monthly) {
      const month = key.slice(6);
      if (month < env.HISTORY_START.slice(0,7) || month > date(Date.now()).slice(0,7))
        return new Response(null, { status: 404 });
      const rows = await env.PRICES.get('year:' + month.slice(0,4), 'json');
      const last = Object.keys(rows ?? {}).filter(d => d.startsWith(month + '-') &&
        d >= env.HISTORY_START && d < date(Date.now())).sort().pop();
      if (!last) return new Response(null, { status: 404 });
      const expires = Math.min(Date.parse(env.RIGHTS_UNTIL), Date.now() + 3600000);
      return Response.json({ quote: rows[last], expires });
    }
    if (key !== 'latest' && (key < env.HISTORY_START || key >= date(Date.now()))) {
      return new Response(null, { status: 404 });
    }
    const quote = key === 'latest' ? await env.PRICES.get(key, 'json') : await read(key);
    if (!quote) return new Response(null, { status: 404 });
    const expires = Math.min(Date.parse(env.RIGHTS_UNTIL),
      key === 'latest' ? quote.timestamp + 4 * DAY : Date.now() + 30 * DAY);
    if (expires <= Date.now()) return new Response(null, { status: 410 });
    const priorDay = date(quote.timestamp - DAY);
    const previous = key === 'latest' && priorDay >= env.HISTORY_START ? await read(priorDay) : undefined;
    return Response.json({ quote, previous, expires }, { headers: { 'Cache-Control': 'private, max-age=300' } });
  },
};
