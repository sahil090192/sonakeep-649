import { GoldItem, GoldPurity, PortfolioSummary, Currency, WeightUnit } from '@/types/gold';
import {
  PURITIES,
  GRAMS_PER_OUNCE,
} from '@/constants/goldData';

export function convertWeight(weight: number, from: WeightUnit, to: WeightUnit): number {
  if (from === to) return weight;
  if (from === 'ounces' && to === 'grams') return weight * GRAMS_PER_OUNCE;
  return weight / GRAMS_PER_OUNCE;
}

export function getWeightInGrams(item: GoldItem): number {
  return item.weightUnit === 'ounces' ? item.weight * GRAMS_PER_OUNCE : item.weight;
}

export function getItemCurrentValue(
  item: GoldItem,
  _currency: Currency,
  liveRates?: Record<GoldPurity, number>
): number {
  const weightInGrams = getWeightInGrams(item);
  const localRate = liveRates ? liveRates[item.purity] : Number.NaN;

  return weightInGrams * localRate;
}

export function getItemDailyChange(
  item: GoldItem,
  _currency: Currency,
  dailyChangePerGram24K: number
): number {
  const weightInGrams = getWeightInGrams(item);
  const purityFactor = getPurityFactor(item.purity);
  const changePerGram = dailyChangePerGram24K * purityFactor;

  return weightInGrams * changePerGram;
}

export function calculatePortfolio(
  items: GoldItem[],
  currency: Currency,
  weightUnit: WeightUnit,
  liveRates?: Record<GoldPurity, number>,
  dailyChangePerGram24K?: number
): PortfolioSummary {
  const activeItems = items.filter((i) => i.status === 'active');

  if (activeItems.length === 0) {
    return {
      totalValue: 0,
      totalWeight: 0,
      itemCount: 0,
      averagePurity: '-',
      dailyChange: 0,
      dailyChangePercent: 0,
    };
  }

  let totalValue = 0;
  let totalWeightGrams = 0;
  let dailyChange = 0;
  const purityCounts: Record<string, number> = {};
  const changePerGram = dailyChangePerGram24K ?? 0;

  for (const item of activeItems) {
    totalValue += getItemCurrentValue(item, currency, liveRates);
    totalWeightGrams += getWeightInGrams(item);
    dailyChange += getItemDailyChange(item, currency, changePerGram);
    purityCounts[item.purity] = (purityCounts[item.purity] || 0) + 1;
  }

  const mostCommonPurity = Object.entries(purityCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '-';
  const totalWeight = weightUnit === 'ounces' ? totalWeightGrams / GRAMS_PER_OUNCE : totalWeightGrams;
  const prevValue = totalValue - dailyChange;
  const dailyChangePercent = prevValue > 0 ? (dailyChange / prevValue) * 100 : 0;

  return {
    totalValue,
    totalWeight,
    itemCount: activeItems.length,
    averagePurity: mostCommonPurity,
    dailyChange,
    dailyChangePercent,
  };
}

export function formatCurrency(amount: number, currency: Currency): string {
  if (!Number.isFinite(amount)) return '—';
  const symbols: Record<Currency, string> = { USD: '$', INR: '₹', AED: 'د.إ' };
  const symbol = symbols[currency];

  if (currency === 'INR') {
    const absAmount = Math.abs(amount);
    const sign = amount < 0 ? '-' : '';

    if (absAmount >= 10000000) {
      return `${sign}${symbol}${(absAmount / 10000000).toFixed(2)}Cr`;
    }
    if (absAmount >= 100000) {
      return `${sign}${symbol}${(absAmount / 100000).toFixed(2)}L`;
    }

    return `${sign}${symbol}${absAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  if (amount >= 1000000) {
    return `${symbol}${(amount / 1000000).toFixed(2)}M`;
  }
  if (amount >= 100000) {
    return `${symbol}${(amount / 1000).toFixed(1)}K`;
  }
  return `${symbol}${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatWeight(weight: number, unit: WeightUnit): string {
  const abbr = unit === 'grams' ? 'g' : 'oz';
  return `${weight.toFixed(2)} ${abbr}`;
}

export function getPurityFactor(purity: GoldPurity): number {
  return PURITIES.find((p) => p.value === purity)?.factor ?? 0.999;
}

// Missing legacy currency is unknown. Never infer it from today's display preference.
export function basisIn(item: GoldItem, target: Currency): number | null {
  const { purchasePrice: amount, purchaseCurrency: source, purchaseFx: fx } = item;
  if (!source || !Number.isFinite(amount) || amount <= 0) return null;
  if (source === target) return amount;
  const from = fx?.[source], to = fx?.[target];
  if (!from || !to || from <= 0 || to <= 0) return null;
  const result = amount / from * to;
  return Number.isFinite(result) && result > 0 ? result : null;
}

export function coveredReturn(items: GoldItem[], currency: Currency, rates?: Record<GoldPurity, number>) {
  let gain = 0;
  let count = 0;
  let estimates = 0;
  for (const item of items) {
    if (item.status !== 'active') continue;
    const basis = basisIn(item, currency);
    const value = getItemCurrentValue(item, currency, rates);
    if (basis === null || !Number.isFinite(value)) continue;
    gain += value - basis;
    count++;
    if (item.basisSource === 'estimate') estimates++;
  }
  return { gain, count, estimates };
}
