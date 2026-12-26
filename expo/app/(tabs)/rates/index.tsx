import { LocalRateEditor } from '@/components/LocalRateEditor';
import { GoldArt } from '@/components/GoldArt';
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TrendingUp, TrendingDown, BarChart3, Clock, Wifi, WifiOff } from 'lucide-react-native';
import { Colors } from '@/constants/colors';
import { useGold } from '@/contexts/GoldContext';
import { PURITIES, GRAMS_PER_OUNCE } from '@/constants/goldData';
import { GoldPurity } from '@/types/gold';
import { formatCurrency } from '@/utils/calculations';

export default function RatesScreen() {
  const insets = useSafeAreaInsets();
  const { settings, liveRates, rateData, ratesLoading, dailyChangePerGram24K } = useGold();


  const getRateDisplay = (purity: GoldPurity) => {
    const baseRate = liveRates ? liveRates[purity] : Number.NaN;
    if (settings.weightUnit === 'grams') {
      return baseRate;
    }
    return baseRate * GRAMS_PER_OUNCE;
  };

  const getChangeForPurity = (purity: GoldPurity) => {
    const factor = (PURITIES.find((p) => p.value === purity)?.factor ?? 0.999);
    const changePerGram = dailyChangePerGram24K * factor;
    if (settings.weightUnit === 'grams') {
      return { change: changePerGram, percent: rateData?.dailyChangePercent ?? 0 };
    }
    return { change: changePerGram * GRAMS_PER_OUNCE, percent: rateData?.dailyChangePercent ?? 0 };
  };

  const unitLabel = settings.weightUnit === 'grams' ? 'g' : 'oz';

  const formatLastUpdated = () => {
    if (!rateData?.lastUpdated) return 'Verified price unavailable';
    try {
      const d = new Date(rateData.lastUpdated);
      const now = new Date();
      const isToday = d.toDateString() === now.toDateString();
      if (isToday) {
        return `Today at ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      }
      return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) +
        ` at ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    } catch {
      return 'Unknown';
    }
  };

  const getSourceTone = () => {
    if (!rateData) return Colors.textTertiary;
    if (rateData.source === 'live') return Colors.green;
    if (rateData.source === 'cache') return Colors.textSecondary;
    return Colors.goldDark;
  };

  const spotChange = getChangeForPurity('24K');
  const spotIsPositive = spotChange.change >= 0;
  const sourceTone = getSourceTone();

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <Text style={styles.title}>Gold rates</Text>
        <View style={styles.lastUpdated}>
          <Clock size={12} color={Colors.textTertiary} />
          <Text style={styles.lastUpdatedText}>{formatLastUpdated()}</Text>
          {rateData?.source === 'live' ? (
            <Wifi size={12} color={Colors.green} />
          ) : rateData?.source === 'cache' ? (
            <WifiOff size={12} color={sourceTone} />
          ) : null}
          {ratesLoading && <ActivityIndicator size="small" color={Colors.gold} />}
        </View>

        {rateData && (
          <View style={styles.statusBanner}>
            <Text style={[styles.statusBannerText, { color: sourceTone }]}>{rateData.sourceLabel}</Text>
            <Text style={styles.statusBannerSubtext}>
              {rateData.source === 'live'
                ? 'International metal value. Changes compare with the previous UTC day’s average.'
                : rateData.source === 'cache'
                  ? 'Showing the last saved price.'
                  : 'Using your 24K price. Market changes are paused.'}
            </Text>
          </View>
        )}

        <View style={styles.spotCard}>
          <View pointerEvents="none" style={{ position: 'absolute', right: 10, top: 9 }}><GoldArt kind="bar" size={68} /></View>
          <Text style={styles.spotLabel}>{rateData?.source === 'manual' ? '24K local price' : '24K spot price'}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={styles.spotValue}>
            {formatCurrency(getRateDisplay('24K'), settings.currency)}/{unitLabel}
          </Text>
          {Number.isFinite(spotChange.change) && (
            <View style={styles.spotChangeRow}>
              {spotIsPositive ? (
                <TrendingUp size={14} color={Colors.green} />
              ) : (
                <TrendingDown size={14} color={Colors.red} />
              )}
              <Text style={[styles.spotChange, !spotIsPositive && { color: Colors.red }]}>
                {spotIsPositive ? '+' : ''}{spotChange.change.toFixed(2)} ({spotChange.percent.toFixed(2)}%)
              </Text>
            </View>
          )}
          {rateData?.source !== 'manual' && !Number.isFinite(spotChange.change) && (
            <View style={styles.spotChangeRow}>
              <Text style={styles.noChangeText}>Prior UTC average unavailable.</Text>
            </View>
          )}

          {rateData && (
            <View style={styles.perOunceRow}>
              <Text style={styles.perOunceLabel}>Per troy ounce</Text>
              <Text style={styles.perOunceValue}>
                {formatCurrency(rateData.rates['24K'] * GRAMS_PER_OUNCE, settings.currency)}
              </Text>
            </View>
          )}
        </View>

        <LocalRateEditor key={settings.currency} />

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <BarChart3 size={16} color={Colors.gold} />
            <Text style={styles.sectionTitle}>Price by purity</Text>
          </View>

          {PURITIES.map((p) => {
            const rate = getRateDisplay(p.value);
            const ch = getChangeForPurity(p.value);
            const isPositive = ch.change >= 0;

            return (
              <View key={p.value} style={styles.rateCard}>
                <View style={styles.rateLeft}>
                  <View style={styles.purityBadge}>
                    <Text style={styles.purityBadgeText}>{p.value}</Text>
                  </View>
                  <View>
                    <Text style={styles.purityName}>{p.label}</Text>
                    <Text style={styles.purityFactor}>{(p.factor * 100).toFixed(1)}% pure</Text>
                  </View>
                </View>
                <View style={styles.rateRight}>
                  <Text style={styles.rateValue}>
                    {formatCurrency(rate, settings.currency)}/{unitLabel}
                  </Text>
                  {Number.isFinite(ch.change) && (
                    <View style={[styles.rateBadge, isPositive ? styles.rateBadgeGreen : styles.rateBadgeRed]}>
                      {isPositive ? (
                        <TrendingUp size={10} color={Colors.green} />
                      ) : (
                        <TrendingDown size={10} color={Colors.red} />
                      )}
                      <Text style={[styles.rateChange, isPositive ? styles.rateChangeGreen : styles.rateChangeRed]}>
                        {isPositive ? '+' : ''}{ch.percent.toFixed(2)}%
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            );
          })}
        </View>

        <View style={styles.disclaimer}>
          <Text style={styles.disclaimerText}>
            Metal value only. A dash means no verified price is available.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 28,
  },
  title: {
    fontFamily: Colors.fontDisplay,
    fontSize: 29,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginTop: 12,
    letterSpacing: -0.65,
  },
  lastUpdated: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    marginBottom: 12,
  },
  lastUpdatedText: {
    fontSize: 12,
    fontWeight: '500' as const,
    color: Colors.textTertiary,
  },
  statusBanner: {
    backgroundColor: Colors.card,
    borderRadius: Colors.radiusLg,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  statusBannerText: {
    fontSize: 13,
    fontWeight: '800' as const,
    letterSpacing: 0.2,
  },
  statusBannerSubtext: {
    fontSize: 12,
    fontWeight: '500' as const,
    color: Colors.textSecondary,
    marginTop: 4,
    lineHeight: 18,
  },
  spotCard: {
    backgroundColor: Colors.peach,
    borderRadius: Colors.radiusLg,
    padding: 17,
    marginBottom: 16,
    borderWidth: 0,
    borderColor: Colors.cardBorder,
    position: 'relative',
    overflow: 'hidden',
  },
  spotAccent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 0,
    backgroundColor: Colors.gold,
  },
  spotLabel: {
    fontSize: 14,
    fontWeight: '500' as const,
    color: Colors.goldDark,
    letterSpacing: 0.45,
  },
  spotValue: {
    marginRight: 60,
    fontFamily: Colors.fontNumber,
    fontSize: 36,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 6,
    letterSpacing: -1,
  },
  spotChangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  spotChange: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.green,
  },
  noChangeText: {
    fontSize: 12,
    fontWeight: '500' as const,
    color: Colors.textTertiary,
    fontStyle: 'italic' as const,
  },
  perOunceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 0.5,
    borderTopColor: Colors.cardBorder,
  },
  perOunceLabel: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
  },
  perOunceValue: {
    fontSize: 16,
    fontWeight: '800' as const,
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  section: {
    marginBottom: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.textSecondary,
    letterSpacing: -0.4,
    fontFamily: Colors.fontDisplay,
  },
  rateCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.card,
    borderRadius: Colors.radiusLg,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    paddingVertical: 12,
  },
  rateLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  purityBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.goldSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  purityBadgeText: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.gold,
    letterSpacing: 0.5,
  },
  purityName: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.textPrimary,
    letterSpacing: -0.2,
  },
  purityFactor: {
    fontSize: 12,
    fontWeight: '500' as const,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  rateRight: {
    alignItems: 'flex-end',
  },
  rateValue: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  rateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Colors.radiusMd,
    marginTop: 4,
  },
  rateBadgeGreen: {
    backgroundColor: Colors.greenMuted,
  },
  rateBadgeRed: {
    backgroundColor: Colors.redMuted,
  },
  rateChange: {
    fontSize: 11,
    fontWeight: '700' as const,
  },
  rateChangeGreen: {
    color: Colors.green,
  },
  rateChangeRed: {
    color: Colors.red,
  },
  disclaimer: {
    paddingVertical: 16,
    marginBottom: 20,
  },
  disclaimerText: {
    fontSize: 12,
    fontWeight: '500' as const,
    color: Colors.textTertiary,
    textAlign: 'center',
    lineHeight: 18,
  },
});
