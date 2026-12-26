import AsyncStorage from '@react-native-async-storage/async-storage';
import { GoldPurity } from '@/types/gold';
import { PURITIES, GRAMS_PER_OUNCE } from '@/constants/goldData';
import { buildMetalPriceHistoricalUrl, buildMetalPriceLatestUrl } from '@/config/runtime';

const RATE_CACHE_KEY = 'sonakeep_gold_rate_cache_v2';
const FETCH_TIMEOUT_MS = 10000;

type GoldRateSource = 'live' | 'cache' | 'fallback';

export interface CachedGoldRate {
  date: string;
  pricePerOunceUSD: number;
  pricePerGramUSD_24K: number;
  rates: Record<GoldPurity, number>;
  fetchedAt: string;
}

interface RateCacheStore {
  today: CachedGoldRate | null;
  yesterday: CachedGoldRate | null;
}

interface FetchResult {
  pricePerOunceUSD: number;
  fetchedAt: string;
}

interface FetchFailure {
  label: string;
  message: string;
}

function getTodayDateString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function deriveAllPurityRates(pricePerGram24K: number): Record<GoldPurity, number> {
  const rates: Record<GoldPurity, number> = {} as Record<GoldPurity, number>;
  for (const p of PURITIES) {
    rates[p.value] = pricePerGram24K * (p.factor / 0.999);
  }
  return rates;
}

async function loadCache(): Promise<RateCacheStore> {
  try {
    const raw = await AsyncStorage.getItem(RATE_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as RateCacheStore;
      console.log('[GoldRateService] Cache loaded:', parsed.today?.date, parsed.yesterday?.date);
      return parsed;
    }
  } catch (e) {
    console.warn('[GoldRateService] Failed to load cache:', e);
  }
  return { today: null, yesterday: null };
}

async function saveCache(store: RateCacheStore): Promise<void> {
  try {
    await AsyncStorage.setItem(RATE_CACHE_KEY, JSON.stringify(store));
    console.log('[GoldRateService] Cache saved for date:', store.today?.date);
  } catch (e) {
    console.warn('[GoldRateService] Failed to save cache:', e);
  }
}

function isReasonableSpotPrice(pricePerOunceUSD: number): boolean {
  return Number.isFinite(pricePerOunceUSD) && pricePerOunceUSD > 1000 && pricePerOunceUSD < 10000;
}

function parsePricePerOunceUSD(data: unknown): number | null {
  if (!data || typeof data !== 'object') {
    return null;
  }

  const payload = data as { success?: unknown; rates?: Record<string, unknown> };
  if (payload.success !== true || !payload.rates || typeof payload.rates !== 'object') {
    return null;
  }

  const directRate = payload.rates.USDXAU;
  if (typeof directRate === 'number' && isReasonableSpotPrice(directRate)) {
    return directRate;
  }

  const inverseRate = payload.rates.XAU;
  if (typeof inverseRate === 'number' && inverseRate > 0) {
    const converted = 1 / inverseRate;
    return isReasonableSpotPrice(converted) ? converted : null;
  }

  return null;
}

export function parseGoldPricePerOunceUSD(data: unknown): number | null {
  return parsePricePerOunceUSD(data);
}

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

export async function getHistoricalGoldRate(date: string): Promise<GoldRateResult> {
  const apiUrl = buildMetalPriceHistoricalUrl(date);
  if (!apiUrl) {
    const fallback = buildCachedRate(FALLBACK_PRICE_PER_OUNCE, date, '');
    return buildResult(fallback, null, 'fallback', 'API key missing');
  }

  try {
    console.log(`[GoldRateService] Fetching historical gold rate for ${date}...`);
    const response = await fetchWithTimeout(apiUrl);

    if (!response.ok) {
      const fallback = buildCachedRate(FALLBACK_PRICE_PER_OUNCE, date, '');
      return buildResult(fallback, null, 'fallback', `Historical API HTTP ${response.status}`);
    }

    const data = await response.json();
    const payload = data as { success?: unknown };
    if (payload.success === false) {
      const failure = getApiErrorLabel(data);
      console.warn(`[GoldRateService] Historical ${failure.label}: ${failure.message}`);
      const fallback = buildCachedRate(FALLBACK_PRICE_PER_OUNCE, date, '');
      return buildResult(fallback, null, 'fallback', failure.label);
    }

    const pricePerOunceUSD = parsePricePerOunceUSD(data);
    if (!pricePerOunceUSD) {
      const fallback = buildCachedRate(FALLBACK_PRICE_PER_OUNCE, date, '');
      return buildResult(fallback, null, 'fallback', 'Historical API response invalid');
    }

    const historical = buildCachedRate(pricePerOunceUSD, date, new Date().toISOString());
    return buildResult(historical, null, 'live', 'Historical month-end rate');
  } catch (e) {
    console.error('[GoldRateService] Historical API fetch failed:', e);
    const fallback = buildCachedRate(FALLBACK_PRICE_PER_OUNCE, date, '');
    return buildResult(fallback, null, 'fallback', 'Historical API fetch failed');
  }
}

function getApiErrorLabel(data: unknown): FetchFailure {
  if (!data || typeof data !== 'object') {
    return {
      label: 'API response unreadable',
      message: 'The pricing API returned an unexpected non-object response.',
    };
  }

  const payload = data as { error?: { statusCode?: unknown; code?: unknown; message?: unknown; info?: unknown } };
  const statusCode = payload.error?.statusCode ?? payload.error?.code;
  const message = payload.error?.message ?? payload.error?.info;

  if (statusCode === 101 || statusCode === 102) {
    return {
      label: 'API key rejected',
      message: typeof message === 'string' ? message : 'The pricing API rejected the configured API key.',
    };
  }

  return {
    label: 'API response invalid',
    message: typeof message === 'string' ? message : 'The pricing API returned an unexpected response structure.',
  };
}

async function fetchFromAPI(): Promise<{ result: FetchResult | null; failure: FetchFailure | null }> {
  const apiUrl = buildMetalPriceLatestUrl();
  if (!apiUrl) {
    console.warn('[GoldRateService] EXPO_PUBLIC_METAL_PRICE_API_KEY is not configured; skipping live rate fetch.');
    return {
      result: null,
      failure: {
        label: 'API key missing',
        message: 'EXPO_PUBLIC_METAL_PRICE_API_KEY is not configured.',
      },
    };
  }

  try {
    console.log('[GoldRateService] Fetching live gold rate from API...');
    const response = await fetchWithTimeout(apiUrl);

    if (!response.ok) {
      console.warn('[GoldRateService] API returned non-OK status:', response.status);
      return {
        result: null,
        failure: {
          label: 'API request failed',
          message: `The pricing API returned HTTP ${response.status}.`,
        },
      };
    }

    const data = await response.json();
    const payload = data as { success?: unknown };
    if (payload.success === false) {
      const failure = getApiErrorLabel(data);
      console.warn(`[GoldRateService] ${failure.label}: ${failure.message}`);
      return { result: null, failure };
    }

    const pricePerOunceUSD = parsePricePerOunceUSD(data);
    if (!pricePerOunceUSD) {
      const failure = getApiErrorLabel(data);
      console.warn(`[GoldRateService] ${failure.label}: ${failure.message}`);
      return { result: null, failure };
    }

    return {
      result: {
        pricePerOunceUSD,
        fetchedAt: new Date().toISOString(),
      },
      failure: null,
    };
  } catch (e) {
    console.error('[GoldRateService] API fetch failed:', e);
    return {
      result: null,
      failure: {
        label: 'API fetch failed',
        message: e instanceof Error ? e.message : 'The pricing API request failed.',
      },
    };
  }
}

function buildCachedRate(pricePerOunceUSD: number, date: string, fetchedAt = new Date().toISOString()): CachedGoldRate {
  const pricePerGramUSD_24K = pricePerOunceUSD / GRAMS_PER_OUNCE;
  return {
    date,
    pricePerOunceUSD,
    pricePerGramUSD_24K,
    rates: deriveAllPurityRates(pricePerGramUSD_24K),
    fetchedAt,
  };
}

const FALLBACK_PRICE_PER_OUNCE = 5000.0;

export interface GoldRateResult {
  rates: Record<GoldPurity, number>;
  pricePerOunceUSD: number;
  pricePerGramUSD_24K: number;
  lastUpdated: string;
  dailyChange: number;
  dailyChangePercent: number;
  isLive: boolean;
  isFetching: boolean;
  source: GoldRateSource;
  sourceLabel: string;
}

function buildResult(
  current: CachedGoldRate,
  previous: CachedGoldRate | null,
  source: GoldRateSource,
  sourceLabel?: string
): GoldRateResult {
  const change = computeDailyChange(current, previous);
  return {
    rates: current.rates,
    pricePerOunceUSD: current.pricePerOunceUSD,
    pricePerGramUSD_24K: current.pricePerGramUSD_24K,
    lastUpdated: current.fetchedAt,
    dailyChange: change.change,
    dailyChangePercent: change.percent,
    isLive: source === 'live',
    isFetching: false,
    source,
    sourceLabel: sourceLabel ?? (source === 'live' ? 'Live data' : source === 'cache' ? 'Cached data' : 'Fallback estimate'),
  };
}

export async function getGoldRates(options: { forceRefresh?: boolean } = {}): Promise<GoldRateResult> {
  const todayStr = getTodayDateString();
  const cache = await loadCache();

  const isCacheValid = Boolean(
    cache.today && cache.today.date === todayStr && isReasonableSpotPrice(cache.today.pricePerOunceUSD)
  );

  if (!options.forceRefresh && isCacheValid && cache.today) {
    console.log('[GoldRateService] Using cached rate for today:', todayStr, `${cache.today.pricePerOunceUSD}/oz`);
    return buildResult(cache.today, cache.yesterday, 'cache');
  }

  const apiFetch = await fetchFromAPI();
  const apiResult = apiFetch.result;

  if (apiResult) {
    const newRate = buildCachedRate(apiResult.pricePerOunceUSD, todayStr, apiResult.fetchedAt);
    const yesterday = cache.today && cache.today.date !== todayStr ? cache.today : cache.yesterday;
    const newCache: RateCacheStore = { today: newRate, yesterday };
    await saveCache(newCache);

    console.log(`[GoldRateService] Live rate: $${newRate.pricePerGramUSD_24K.toFixed(2)}/g (24K)`);
    return buildResult(newRate, yesterday, 'live');
  }

  if (cache.today && isReasonableSpotPrice(cache.today.pricePerOunceUSD)) {
    console.log('[GoldRateService] API failed, using last cached rate from:', cache.today.date);
    return buildResult(cache.today, cache.yesterday, 'cache');
  }

  console.log('[GoldRateService] No cache, no API. Using fallback rate.');
  const fallback = buildCachedRate(FALLBACK_PRICE_PER_OUNCE, todayStr, '');
  return buildResult(fallback, null, 'fallback', apiFetch.failure?.label);
}

function computeDailyChange(
  current: CachedGoldRate,
  previous: CachedGoldRate | null
): { change: number; percent: number } {
  if (!previous) {
    return { change: 0, percent: 0 };
  }
  const change = current.pricePerGramUSD_24K - previous.pricePerGramUSD_24K;
  const percent = previous.pricePerGramUSD_24K > 0
    ? (change / previous.pricePerGramUSD_24K) * 100
    : 0;
  return { change, percent };
}
