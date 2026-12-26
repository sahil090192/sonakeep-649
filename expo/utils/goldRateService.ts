import AsyncStorage from '@react-native-async-storage/async-storage';
import { priceEndpoint } from '@/config/runtime';
import { GoldPurity, Currency } from '@/types/gold';
import { GRAMS_PER_OUNCE, PURITIES } from '@/constants/goldData';

type Observation = { oz: number; INR?: number; AED?: number; receiptFx?: Partial<Record<Currency, number>>; timestamp: number };
type Packet = { quote: Observation; previous?: Observation; expires: number };
const DAY = 86400000;
const day = (t: number) => new Date(t).toISOString().slice(0, 10);
const pending = new Map<string, Promise<Packet>>();

function validate(packet: Packet, key: string) {
  const now = Date.now();
  if (!Number.isFinite(packet.expires) || packet.expires <= now) throw Error('Quote expired');
  function check(q: Observation) {
    if (![q.oz, q.INR ?? 1, q.AED ?? 1, q.timestamp, ...Object.values(q.receiptFx ?? {})].every(v => Number.isFinite(v) && v > 0)
      || q.timestamp > now + 300000) throw Error('Invalid quote');
  }
  check(packet.quote);
  if (key === 'latest' && now - packet.quote.timestamp >= 4 * DAY) throw Error('Stale price');
  const observed = day(packet.quote.timestamp);
  if (key.startsWith('month/')) {
    if (observed.slice(0,7) !== key.slice(6) || observed >= day(now)) throw Error('Wrong reference month');
  } else if (key !== 'latest' && observed !== key) throw Error('Historical date mismatch');
  if (packet.previous) {
    check(packet.previous);
    if (day(packet.previous.timestamp) !== day(packet.quote.timestamp - DAY)) throw Error('Wrong previous average');
  }
  return packet;
}

async function read(key: string): Promise<Packet> {
  const url = priceEndpoint(key);
  const slot = 'prices:v5:' + (url.startsWith('http://127.0.0.1:') ? 'simulator/' + key : url);
  let saved: Packet | undefined;
  try {
    const raw = await AsyncStorage.getItem(slot);
    if (raw) saved = validate(JSON.parse(raw), key);
  } catch { /* Invalid data is never used. */ }
  if (saved && (key !== 'latest' || Date.now() - saved.quote.timestamp < 1800000)) return saved;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), url.startsWith('http://127.0.0.1:') ? 30000 : 10000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      if ([401, 403, 410].includes(response.status)) {
        saved = undefined;
        await AsyncStorage.removeItem(slot);
      }
      throw Error('Prices unavailable');
    }
    const packet = validate(await response.json(), key);
    if (saved && packet.quote.timestamp < saved.quote.timestamp) return saved;
    await AsyncStorage.setItem(slot, JSON.stringify(packet)).catch(() => undefined);
    return packet;
  } catch (error) {
    if (saved && saved.expires > Date.now()) return saved;
    throw error;
  } finally { clearTimeout(timer); }
}

function load(key: string) {
  const existing = pending.get(key);
  if (existing) return existing;
  const job = read(key).finally(() => pending.delete(key));
  pending.set(key, job);
  return job;
}

function formatted({ quote, previous, expires }: Packet, currency: Currency) {
  if (currency !== 'USD' && !quote[currency]) throw Error('Missing exchange rate');
  if (currency !== 'USD' && !previous?.[currency]) previous = undefined;
  const fx = (q: Observation) => currency === 'USD' ? 1 : q[currency] ?? NaN;
  const gram = (q: Observation) => q.oz * fx(q) / GRAMS_PER_OUNCE;
  const price = gram(quote);
  const rates = Object.fromEntries(PURITIES.map(p => [p.value, price * p.factor])) as Record<GoldPurity, number>;
  const stale = Date.now() - quote.timestamp > 2 * 3600000;
  const delta = previous && !stale ? price - gram(previous) : undefined;
  return {
    rates, expires, exchange: { USD: 1, INR: quote.INR, AED: quote.AED }, receiptExchange: { USD: 1, INR: quote.INR, AED: quote.AED, ...quote.receiptFx },
    lastUpdated: new Date(quote.timestamp).toISOString(),
    dailyChange: delta,
    dailyChangePercent: previous && !stale ? 100 * (price / gram(previous) - 1) : undefined,
    source: stale ? 'cache' : 'live',
    sourceLabel: (stale ? 'Last known · ' : 'As of ') + new Date(quote.timestamp).toLocaleString(),
  };
}
export const getGoldRates = () => load('latest');
export function localize(packet: Packet, currency: Currency) {
  if (currency !== 'USD' && !packet.quote[currency]) return null;
  return formatted(packet, currency);
}
export async function getHistoricalGoldRate(date: string, currency: Currency, monthOnly = false) {
  if (monthOnly && /^\d{4}-\d{2}-\d{2}$/.test(date) && day(Date.parse(date)) === date) {
    return formatted(await load('month/' + date.slice(0,7)), currency);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date >= day(Date.now()) || day(Date.parse(date)) !== date)
    throw Error('No published average for this date');
  return formatted(await load(date), currency);
}

export type LocalRate = { perGram: number; savedAt: number };

export function parseLocalRate(text: string, grams: 1 | 10) {
  const amount = text.trim();
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) return null;
  return Number(amount) / grams;
}

export function manualQuote(entry?: LocalRate) {
  if (!entry || !Number.isFinite(entry.perGram) || entry.perGram <= 0 ||
      entry.perGram >= 1e9 || !Number.isFinite(entry.savedAt) || entry.savedAt <= 0 ||
      entry.savedAt > Date.now() + 300000) return null;
  // A jeweller's 24K quote already includes its fineness.
  const base = PURITIES.find(p => p.value === '24K')!.factor;
  const rates = Object.fromEntries(PURITIES.map(p =>
    [p.value, entry.perGram * (p.factor / base)])) as Record<GoldPurity, number>;
  const saved = new Date(entry.savedAt);
  return { rates, source: 'manual', sourceLabel: 'Local rate · ' + saved.toLocaleDateString(),
    lastUpdated: saved.toISOString(), dailyChange: undefined, dailyChangePercent: undefined };
}
