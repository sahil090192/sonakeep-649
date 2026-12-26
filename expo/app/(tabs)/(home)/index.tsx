import { useDaylight } from '@/components/Daylight';
import { useIsFocused } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { GoldArt, Bazaar, Kite, washes } from '@/components/GoldArt';
import { SoftPress, UpdatedValue, Reveal, useReducedMotion } from '@/components/Motion';
import MintedGold from '@/components/MintedGold';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  RefreshControl,
  useWindowDimensions,
  Platform,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Eye, EyeOff, Plus, TrendingUp, TrendingDown, Weight, Layers, ChartNoAxesCombined, LockKeyhole, ChevronRight } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useGold, useActiveItems } from '@/contexts/GoldContext';
import { coveredReturn, formatCurrency, formatWeight, getItemCurrentValue, getItemDailyChange } from '@/utils/calculations';
import { CATEGORIES } from '@/constants/goldData';
import { GoldItem, GoldCategory } from '@/types/gold';

const CATEGORY_COLORS: Record<string, string> = {
  jewelry: '#DCA649',
  coin: Colors.textPrimary,
  bar: '#CB6743',
  heirloom: '#9D81B4',
};

const GOLD_FACTS = [
  'Gold is so malleable that one ounce can be hammered into a sheet roughly the size of a small room.',
  'Olympic gold medals are mostly silver. The gold is more of a very fancy jacket.',
  'Nearly all the gold ever mined is still around somewhere. Gold is basically history with a resale value.',
  'Gold does not tarnish because it is remarkably uninterested in reacting with oxygen.',
  'A single gram of gold can be drawn into a wire more than a mile long.',
  'Fort Knox holds gold, but also an excellent brand position.',
  'Pure gold is soft enough that everyday jewelry usually needs other metals for backbone.',
  'The word carat once came from carob seeds, because ancient traders liked tiny natural scales.',
  'Gold has been found on every continent, including Antarctica.',
  'A gold bar in a movie often looks easy to lift. A real 400 oz bar weighs about 27.5 pounds.',
  'Gold is edible in tiny leaf form, though your spreadsheet will not count it as nutrition.',
  'Astronaut helmet visors use a thin gold coating to reflect solar radiation.',
  'Gold is an excellent conductor, which is why it quietly lives inside many electronics.',
  'The ocean contains dissolved gold, but collecting it is wildly uneconomical.',
  'Gold leaf can be so thin that light passes through it with a greenish tint.',
  'The largest gold coin ever made weighs a full metric ton.',
  'Gold has been used as money, medicine, jewelry, art, circuitry, and flex.',
  'In ancient Egypt, gold was associated with the skin of the gods. Modest branding, really.',
  'Most investment gold is measured in troy ounces, not the ounces used for groceries.',
  'Gold can be recycled again and again without losing its shine or purity.',
  'The chemical symbol Au comes from aurum, Latin for shining dawn.',
  'Central banks still hold gold because even modern finance likes something heavy in the basement.',
  'Gold is dense: a cube about 1 foot wide would weigh more than half a ton.',
  'The earliest known gold artifacts are over 6,000 years old.',
  'Gold fever is old. The paperwork around it is newer, and somehow less glamorous.',
];

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { portfolio, settings, rateData, liveRates, refreshRates, updateSettings } = useGold();
  const activeItems = useActiveItems();
  const [refreshing, setRefreshing] = React.useState(false);

  const reduced = useReducedMotion();
  const scene = useDaylight();
  const focused = useIsFocused();
  const scroll = React.useRef(new Animated.Value(0)).current;
  const [factIndex, setFactIndex] = React.useState(() => new Date().getDate() % GOLD_FACTS.length);
  const shift = (distance: number) => reduced ? 0 : scroll.interpolate({
    inputRange: [-90, 0, 190], outputRange: [-distance * 0.55, 0, distance], extrapolate: 'clamp',
  });

  const togglePrivacy = () => {
    if (Platform.OS !== 'web') Haptics.selectionAsync();
    updateSettings({ privacyMode: !settings.privacyMode });
  };

  const onRefresh = React.useCallback(async () => {
    setRefreshing(true);
    try { await refreshRates(); } finally { setRefreshing(false); }
  }, [refreshRates]);

  const handleAddItem = (category?: GoldCategory) => {
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push(category ? { pathname: '/add-item', params: { category } } : '/add-item');
  };

  const isPositive = portfolio.dailyChange >= 0;

  const getCategoryCount = (category: string) =>
    activeItems.filter((i) => i.category === category).length;

  const { gain: totalGainLoss, count: covered, estimates } = coveredReturn(activeItems, settings.currency, liveRates);
  const gainLossIsPositive = totalGainLoss >= 0;
  const hasCostBasis = covered > 0;
  const ratePerGram24K = rateData
    ? rateData.rates['24K']
    : null;
  const categoryMix = CATEGORIES.map((cat) => {
    const amount = activeItems
      .filter((item) => item.category === cat.value)
      .reduce((sum, item) => sum + getItemCurrentValue(item, settings.currency, liveRates), 0);
    return {
      category: cat.value,
      label: cat.value === 'bar' ? 'Bullion' : cat.label,
      amount,
      count: getCategoryCount(cat.value),
      color: CATEGORY_COLORS[cat.value],
    };
  }).filter((cat) => cat.amount > 0 || cat.count > 0);

  const recentItems = activeItems.slice(0, 3);
  const goldFact = GOLD_FACTS[factIndex];

  const balance = settings.privacyMode ? '••••••' : formatCurrency(portfolio.totalValue, settings.currency);
  // Show the same metal price basis as Rates, without rounding to lakhs.
  const jewelleryQuote = settings.currency === 'INR' && liveRates && Number.isFinite(liveRates['22K'])
    ? settings.privacyMode ? '••••' : '₹' + Math.round(liveRates['22K'] * 10).toLocaleString('en-IN')
    : null;
  const quote = settings.privacyMode ? '••••' : ratePerGram24K === null ? '—' : formatCurrency(ratePerGram24K, settings.currency);

  return (
    <View style={styles.container}>
      {focused && <StatusBar style={scene.sky === Colors.hero ? 'dark' : 'light'} />}
      <View style={{ height: insets.top, backgroundColor: scene.sky[0] }} />
      <Animated.ScrollView
        scrollEventThrottle={16}
        onScroll={reduced ? undefined : Animated.event(
          [{ nativeEvent: { contentOffset: { y: scroll } } }], { useNativeDriver: Platform.OS !== 'web' }
        )}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.action} />
        }
      >
        <View>
          <LinearGradient colors={scene.sky} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} locations={[0, 0.34, 1]} style={styles.portfolioCard}>
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateY: shift(15) }] }]}>
              <Bazaar stone={scene.stone} night={scene.night} />
            </Animated.View>
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateY: shift(-22) }, { translateX: shift(8) }] }]}>
              <Kite refreshing={refreshing} />
            </Animated.View>
            <View style={styles.header}>
              <Text style={styles.greeting}>SonaKeep</Text>
              <SoftPress accessibilityLabel="Add gold item" style={styles.addButton}
                onPress={() => handleAddItem()} testID="add-item-button">
                <Plus size={17} strokeWidth={3} color={Colors.action} />
                <Text style={styles.addLabel}>Add</Text>
              </SoftPress>
            </View>
            <Animated.View style={[styles.coin, { transform: [{ translateY: shift(8) }] }]}>
              <MintedGold size={101} />
            </Animated.View>
            <View style={styles.balanceHeader}>
              <Text style={styles.portfolioLabel}>Portfolio value</Text>
              <SoftPress style={styles.privacy} testID="toggle-privacy" onPress={togglePrivacy}
                accessibilityLabel={settings.privacyMode ? 'Show portfolio values' : 'Hide portfolio values'}>
                {settings.privacyMode ? <EyeOff size={18} color="white" /> : <Eye size={18} color="white" />}
              </SoftPress>
            </View>
            <UpdatedValue value={balance} hidden={settings.privacyMode}>
              <Text style={styles.portfolioValue} numberOfLines={1} adjustsFontSizeToFit>{balance}</Text>
            </UpdatedValue>
            {activeItems.length > 0 && rateData && rateData.source === 'live' && Number.isFinite(portfolio.dailyChange) && !settings.privacyMode ? (
              <View style={styles.changeRow}>
                {isPositive ? <TrendingUp size={16} color="#FFF6D1" /> : <TrendingDown size={16} color="#FFE1D9" />}
                <Text style={[styles.changeText, { color: isPositive ? '#FFF6D1' : '#FFE1D9' }]}>
                  {isPositive ? '+' : '−'}{formatCurrency(Math.abs(portfolio.dailyChange), settings.currency)} ({portfolio.dailyChangePercent.toFixed(2)}%)
                </Text>
                <Text style={styles.changePeriod}>vs prior UTC average</Text>
              </View>
            ) : (
              <View style={styles.changeRow}>
                <LockKeyhole size={13} color="#FFF5ED" />
                <Text style={styles.changePeriod}>{settings.privacyMode ? 'Values hidden' : !rateData ? 'Price unavailable' : rateData.sourceLabel}</Text>
              </View>
            )}
          </LinearGradient>

          {activeItems.length > 0 && (
            <>
            <PortfolioMetrics
              weight={settings.privacyMode ? '••' : formatWeight(portfolio.totalWeight, settings.weightUnit)}
              pieces={portfolio.itemCount}
              change={settings.privacyMode ? '••' : hasCostBasis
                ? `${gainLossIsPositive ? '+' : '−'}${formatCurrency(Math.abs(totalGainLoss), settings.currency)}`
                : '—'}
              loss={!settings.privacyMode && hasCostBasis && !gainLossIsPositive}
            />
            {!settings.privacyMode && rateData && (
              <Text style={styles.coverage}>
                Gain / loss covers {covered} of {activeItems.length} pieces{estimates ? ' · ' + estimates + ' estimated' : ''}
                {covered < activeItems.length ? ' · Check purchase prices and FX in Holdings' : ''}
              </Text>
            )}
            </>
          )}

          <View style={styles.categoryPanel}>
            <Text style={styles.sectionTitle}>{activeItems.length ? 'Add to your collection' : 'What gold do you own?'}</Text>
            <Text style={styles.caption}>Choose a type to add a piece</Text>
            <View style={styles.types}>
              {CATEGORIES.map(({ value, label }) => (
                <SoftPress key={value} tilt={{ jewelry: -4, bar: 0, coin: 5, heirloom: -3 }[value]}
                  accessibilityLabel={'Add ' + label} testID={'quick-add-' + value}
                  style={styles.type} onPress={() => handleAddItem(value)}>
                  <View style={[styles.artTile, { backgroundColor: washes[value] }]}>
                    <GoldArt kind={value} size={62} />
                  </View>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={styles.typeName}>{label}</Text>
                </SoftPress>
              ))}
            </View>
          </View>

          <View style={styles.ruleRow}>
            <Text style={styles.ruleTitle}>GOLD RATES</Text>
            <View style={styles.rule} />
          </View>
          <SoftPress style={styles.quote} onPress={() => router.push('/rates')}>
            <View style={styles.quoteIcon}>
              <ChartNoAxesCombined size={19} color={Colors.foil} />
            </View>
            <View style={{ flex: 1, gap: 5 }}>
              <View style={styles.priceLine}>
                <Text style={styles.recentItemName}>24K gold · 1 g</Text>
                <UpdatedValue value={quote} hidden={settings.privacyMode}>
                  <Text style={styles.recentItemPrice}>{quote}</Text>
                </UpdatedValue>
              </View>
              {jewelleryQuote !== null && (
                <View style={styles.priceLine}>
                  <Text style={styles.recentItemName}>22K gold · 10 g</Text>
                  <UpdatedValue value={jewelleryQuote} hidden={settings.privacyMode}>
                    <Text style={styles.recentItemPrice}>{jewelleryQuote}</Text>
                  </UpdatedValue>
                </View>
              )}
              <Text style={styles.recentItemMeta}>
                {rateData?.sourceLabel ?? 'Price unavailable'}{jewelleryQuote !== null ? ' · Metal value only' : ''}
              </Text>
            </View>
            <ChevronRight size={16} color={Colors.textTertiary} />
          </SoftPress>

          {activeItems.length > 0 && rateData && <AssetMixChart categoryMix={categoryMix} totalValue={portfolio.totalValue} />}

          {recentItems.length > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Recent items</Text>
                <TouchableOpacity onPress={() => router.push('/holdings')}>
                  <Text style={styles.seeAll}>See All</Text>
                </TouchableOpacity>
              </View>
              {recentItems.map((item) => (
                <RecentItemRow
                  key={item.id}
                  item={item}
                  currency={settings.currency}
                  privacyMode={settings.privacyMode}
                  onPress={() => router.push(`/item-detail?id=${item.id}`)}
                />
              ))}
            </View>
          )}

          <SoftPress style={styles.goldFact} testID="next-fact"
            accessibilityLabel={goldFact + ' Next gold fact'}
            onPress={() => setFactIndex(index => (index + 1) % GOLD_FACTS.length)}>
            <View style={{ flex: 1 }}>
              <Text style={styles.factTitle}>Did you know?</Text>
              <Reveal key={factIndex}><Text style={styles.goldFactText}>{goldFact}</Text></Reveal>
              <View style={styles.next}><Text style={styles.nextText}>Next fact</Text><ChevronRight size={14} color="#563798" /></View>
            </View>
            <Reveal key={factIndex}>
              <GoldArt kind={CATEGORIES[factIndex % CATEGORIES.length].value} size={66} />
            </Reveal>
          </SoftPress>
        </View>
      </Animated.ScrollView>
    </View>
  );
}

function PortfolioMetrics({ weight, pieces, change, loss }: {
  weight: string; pieces: number; change: string; loss: boolean;
}) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = (width - 2 * Colors.gutter) / fontScale < 288;
  const metrics = [
    { label: 'Weight', value: weight, icon: Weight },
    { label: 'Pieces', value: String(pieces), icon: Layers },
    { label: 'Gain / loss', value: change, icon: ChartNoAxesCombined },
  ];

  return (
    <View style={[styles.metricsRow, stacked && styles.metricsStack]}>
      {metrics.map(({ label, value, icon: Icon }, index) => (
        <View key={label} accessible accessibilityLabel={label + ', ' + value}
          style={stacked
            ? [styles.metricLine, index > 0 && styles.lineDivider]
            : [styles.metricCard, index === 1 && styles.piecesColumn]}>
          <View style={styles.metricIconWrap}>
            <Icon size={14} color={Colors.gold} />
          </View>
          {stacked && <Text style={styles.metricLabel}>{label}</Text>}
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72}
            style={[styles.metricValue, stacked && styles.lineValue, index === 2 && loss && styles.metricValueLoss]}>
            {value}
          </Text>
          {!stacked && <Text style={styles.metricLabel}>{label}</Text>}
        </View>
      ))}
    </View>
  );
}

function AssetMixChart({
  categoryMix,
  totalValue,
}: {
  categoryMix: { category: string; label: string; amount: number; count: number; color: string }[];
  totalValue: number;
}) {
  const [selection, setSelection] = React.useState<string | null>(null);
  const selected = categoryMix.find(cat => cat.category === selection);
  const count = selected?.count ?? categoryMix.reduce((n, cat) => n + cat.count, 0);
  const size = 98;
  const strokeWidth = 10;
  const radius = (size - strokeWidth - 6) / 2;
  const circumference = 2 * Math.PI * radius;
  let accumulated = 0;

  return (
    <View style={styles.insightCard}>
      <View style={styles.allocationHeading}>
        <Text style={styles.insightTitle}>Allocation</Text>
        <Text style={styles.allocationHint}>{selected ? 'Tap again to reset' : 'Tap a category'}</Text>
      </View>

      <View style={styles.assetMixBody}>
        <View style={styles.chartWrap}>
          <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={Colors.cardBorder}
              strokeWidth={strokeWidth}
              fill="none"
            />
            {categoryMix.map((cat) => {
              const portion = totalValue > 0 ? cat.amount / totalValue : 0;
              if (portion <= 0) return null;
              const space = categoryMix.length > 1 ? Math.min(3, portion * circumference * 0.2) : 0;
              const dash = portion * circumference - space;
              const gap = circumference - dash;
              const offset = -accumulated * circumference;
              accumulated += portion;

              return (
                <Circle
                  key={cat.category}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  stroke={cat.color}
                  opacity={!selected || selected === cat ? 1 : 0.22}
                  strokeWidth={selected === cat ? 14 : strokeWidth}
                  strokeDasharray={`${dash} ${gap}`}
                  strokeDashoffset={offset}
                  strokeLinecap="butt"
                  fill="none"
                  rotation="-90"
                  originX={size / 2}
                  originY={size / 2}
                />
              );
            })}
          </Svg>
          <View pointerEvents="none" style={styles.chartCenter}>
            <Reveal key={selected?.category ?? 'all'}>
              <Text style={styles.pieceCount}>{count}</Text>
              <Text style={styles.pieceUnit}>{count === 1 ? 'piece' : 'pieces'}</Text>
            </Reveal>
          </View>
        </View>

        <View style={styles.mixLegend}>
          {categoryMix.map((cat) => {
            const percent = totalValue > 0 ? (cat.amount / totalValue) * 100 : 0;
            return (
              <SoftPress key={cat.category} testID={'allocation-' + cat.category}
                accessibilityState={{ selected: selected === cat }}
                accessibilityLabel={cat.label + ', ' + percent.toFixed(0) + ' percent, ' + cat.count + ' pieces'}
                style={[styles.mixLegendRow, selected === cat && styles.selectedRow]}
                onPress={() => setSelection(selected === cat ? null : cat.category)}>
                <View style={[styles.mixLegendDot, { backgroundColor: cat.color }]} />
                <Text style={styles.mixLegendLabel}>{cat.label}</Text>
                <Text style={styles.mixLegendValue}>{percent.toFixed(0)}%</Text>
              </SoftPress>
            );
          })}
        </View>
      </View>
    </View>
  );
}

function RecentItemRow({
  item,
  currency,
  privacyMode,
  onPress,
}: {
  item: GoldItem;
  currency: import('@/types/gold').Currency;
  privacyMode: boolean;
  onPress: () => void;
}) {
  const { liveRates: rates, dailyChangePerGram24K: changePerGram } = useGold();
  const value = getItemCurrentValue(item, currency, rates);
  const change = getItemDailyChange(item, currency, changePerGram);
  const isPositive = change >= 0;

  return (
    <SoftPress style={styles.recentItem} onPress={onPress}>
      <View style={styles.recentItemIcon}>
        <GoldArt kind={item.category} size={40} />
      </View>
      <View style={styles.recentItemInfo}>
        <Text style={styles.recentItemName} numberOfLines={1}>{item.name}</Text>
        <Text style={styles.recentItemMeta}>
          {privacyMode ? '' : formatWeight(item.weight, item.weightUnit) + ' · '}{item.purity}
        </Text>
      </View>
      <View style={styles.recentItemValue}>
        <Text style={styles.recentItemPrice}>
          {privacyMode ? '••••' : formatCurrency(value, currency)}
        </Text>
        <Text style={[styles.recentItemChange, isPositive ? styles.changeTextGreen : styles.changeTextRed]}>
          {privacyMode || !rates || !Number.isFinite(change) ? '' : (isPositive ? '+' : '') + change.toFixed(2)}
        </Text>
      </View>
    </SoftPress>
  );
}

const styles = StyleSheet.create({
  coin: { position: 'absolute', right: 46, top: 60, zIndex: 1 },
  addLabel: { color: Colors.action, fontWeight: '800', fontSize: 14 },
  categoryPanel: {
    padding: 15, marginBottom: 18, borderRadius: 21, backgroundColor: Colors.card,
    shadowColor: '#41261D', shadowOpacity: 0.065, shadowRadius: 9,
    shadowOffset: { width: 0, height: 4 }, elevation: 2,
  },
  caption: { color: Colors.textSecondary, fontSize: 13, marginTop: 1, marginBottom: 13 },
  types: { flexDirection: 'row', gap: 8 },
  type: { flex: 1, alignItems: 'center' },
  artTile: { width: '100%', borderRadius: 17, height: 71, alignItems: 'center', justifyContent: 'center' },
  typeName: { fontSize: 13, fontWeight: '600', marginTop: 6, color: Colors.textPrimary },
  ruleRow: { flexDirection: 'row', gap: 12, alignItems: 'center', marginBottom: 10 },
  ruleTitle: { fontSize: 12, fontWeight: '800', letterSpacing: 1.65, color: Colors.textSecondary },
  rule: { height: 1, flex: 1, backgroundColor: '#DEDEE6' },
  factTitle: { color: '#563798', fontWeight: '800', fontSize: 16, letterSpacing: -0.4, marginBottom: 4 },
  priceLine: {
    flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between',
    flexWrap: 'wrap', columnGap: 8,
  },
  quoteIcon: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.action,
    alignItems: 'center', justifyContent: 'center',
  },
  quote: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 15,
    backgroundColor: Colors.card, borderRadius: Colors.radiusLg, marginBottom: 16,
  },
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    paddingHorizontal: Colors.gutter,
    paddingBottom: 28,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 13,
  },
  greeting: {
    fontFamily: Colors.wordmark, fontSize: 29, letterSpacing: -1.2, color: Colors.white,
  },
  addButton: {
    flexDirection: 'row', gap: 3, alignItems: 'center', justifyContent: 'center',
    borderRadius: 24, paddingHorizontal: 14, minHeight: 44, backgroundColor: Colors.white,
  },
  portfolioCard: {
    marginHorizontal: -Colors.gutter, paddingHorizontal: 21,
    paddingTop: 7, paddingBottom: 100, marginBottom: 12,
    borderBottomLeftRadius: 26, borderBottomRightRadius: 26, overflow: 'hidden',
  },
  balanceHeader: { flexDirection: 'row', alignItems: 'center', marginRight: 120, marginVertical: -8 },
  privacy: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  portfolioLabel: {
    color: '#FFF8F3', fontSize: 15, fontWeight: '600', flexShrink: 1,
  },
  portfolioValue: {
    fontFamily: Colors.fontNumber,
    fontSize: 38,
    fontWeight: '800',
    color: Colors.white,
    marginTop: 3,
    letterSpacing: -1.4,
    marginRight: 123,
    height: 50,
    fontVariant: ['tabular-nums'],
  },
  changeRow: {
    marginRight: 112,
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 9,
    gap: 8,
    flexWrap: 'wrap',
  },
  changeText: {
    fontSize: 13,
    flexShrink: 1,
    fontWeight: '700' as const,
  },
  changeTextGreen: {
    color: Colors.green,
  },
  changeTextRed: {
    color: Colors.red,
  },
  changePeriod: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: '#FFF5ED',
    letterSpacing: 0,
  },
  coverage: { color: Colors.textSecondary, fontSize: 12, marginBottom: 12, paddingHorizontal: 6 },
  metricsRow: {
    flexDirection: 'row',
    marginBottom: 12,
    backgroundColor: Colors.card,
    borderRadius: 18,
    paddingVertical: 14,
  },
  metricCard: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    paddingHorizontal: 5,
    gap: 3,
  },
  piecesColumn: {
    flex: 0.64,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.cardBorder,
  },
  metricIconWrap: {
    width: 24, height: 24, borderRadius: 12, marginBottom: 2,
    backgroundColor: Colors.goldSubtle, alignItems: 'center', justifyContent: 'center',
  },
  metricValue: {
    width: '100%',
    textAlign: 'center',
    fontFamily: Colors.fontNumber,
    fontVariant: ['tabular-nums'],
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '700',
    letterSpacing: -0.35,
    color: Colors.textPrimary,
  },
  metricValueLoss: { color: Colors.red },
  metricLabel: { fontSize: 12, lineHeight: 16, fontWeight: '500', color: Colors.textTertiary },
  metricsStack: { flexDirection: 'column', paddingHorizontal: 14, paddingVertical: 4 },
  metricLine: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 8, flexWrap: 'wrap' },
  lineDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.cardBorder },
  lineValue: { width: 'auto', marginLeft: 'auto', textAlign: 'right', maxWidth: '100%' },
  section: {
    marginBottom: 19,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: 0,
    letterSpacing: -0.4,
    fontFamily: Colors.fontDisplay,
  },
  insightCard: {
    flex: 0,
    minHeight: 0,
    backgroundColor: Colors.card,
    borderRadius: Colors.radiusLg,
    borderWidth: 0,
    borderColor: Colors.cardBorder,
    padding: 15,
    marginBottom: 15,
  },
  insightTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: Colors.textPrimary,
    letterSpacing: -0.4,
    marginBottom: 0,
    fontFamily: Colors.fontDisplay,
  },
  assetMixBody: {
    alignItems: 'center',
    justifyContent: 'space-between',
    flex: 0,
    paddingTop: 10,
    flexDirection: 'row',
    gap: 12,
  },
  allocationHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  allocationHint: { fontSize: 12, color: Colors.textTertiary },
  chartCenter: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  pieceCount: { fontSize: 22, fontWeight: '800', color: Colors.textPrimary, textAlign: 'center' },
  pieceUnit: { fontSize: 11, fontWeight: '500', color: Colors.textSecondary, textAlign: 'center' },
  selectedRow: { backgroundColor: Colors.peach },
  chartWrap: {
    width: 98,
    height: 98,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mixLegend: {
    width: 'auto',
    gap: 1,
    flex: 1,
  },
  mixLegendRow: {
    minHeight: 44, paddingHorizontal: 7, borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mixLegendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  mixLegendLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500' as const,
    color: Colors.textSecondary,
  },
  mixLegendValue: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.textPrimary,
  },
  seeAll: {
    fontSize: 13,
    color: Colors.gold,
    fontWeight: '700' as const,
    marginBottom: 14,
  },
  recentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    borderRadius: Colors.radiusLg,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  recentItemIcon: {
    width: 40,
    height: 40,
    borderRadius: 50,
    backgroundColor: Colors.goldSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentItemInfo: {
    flex: 1,
    marginLeft: 12,
  },
  recentItemName: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.textPrimary,
    letterSpacing: -0.2,
  },
  recentItemMeta: {
    fontSize: 12,
    fontWeight: '500' as const,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  recentItemValue: {
    alignItems: 'flex-end',
  },
  recentItemPrice: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textPrimary,
    letterSpacing: -0.3,
    fontFamily: Colors.fontNumber,
  },
  recentItemChange: {
    fontSize: 12,
    fontWeight: '600' as const,
    marginTop: 2,
  },
  next: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  nextText: { fontSize: 12, fontWeight: '700', color: '#563798' },
  goldFact: {
    backgroundColor: '#EEE9FF', borderRadius: 18, padding: 16, gap: 12,
    flexDirection: 'row', alignItems: 'center', marginBottom: 6,
  },
  goldFactText: {
    fontSize: 13, lineHeight: 18, color: '#49415D',
  },
});
