import { ChoiceArt } from '@/components/GoldArt';
import { SoftPress } from '@/components/Motion';
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { X, ChevronDown, Calendar, MapPin, FileText, Check } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useGold } from '@/contexts/GoldContext';
import { CATEGORIES, PURITIES, CURRENCIES, GRAMS_PER_OUNCE } from '@/constants/goldData';
import { Currency, GoldCategory, GoldPurity, GoldItem } from '@/types/gold';
import { getHistoricalGoldRate } from '@/utils/goldRateService';
import { formatCurrency } from '@/utils/calculations';

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function getMonthEndDate(year: number, monthIndex: number): string {
  const date = new Date(year, monthIndex + 1, 0);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00`);
  return !Number.isNaN(date.getTime()) && value === `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function isFutureIsoDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return date.getTime() > today.getTime();
}

export default function AddItemScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { addItem, settings } = useGold();

  const [name, setName] = useState('');
  const params = useLocalSearchParams<{ category?: string }>();
  const [category, setCategory] = useState<GoldCategory>(() =>
    CATEGORIES.find(cat => cat.value === params.category)?.value ?? 'jewelry'
  );
  const [weight, setWeight] = useState('');
  const [purity, setPurity] = useState<GoldPurity>('22K');
  const [currency, setCurrency] = useState<Currency>(settings.currency);
  const [estimate, setEstimate] = useState<{ key: string; day: string; fx: Partial<Record<Currency, number>> }>();
  const generation = React.useRef(0);
  const [purchasePrice, setPurchasePrice] = useState('');
  const [purchaseDate, setPurchaseDate] = useState('');
  const [showCalendar, setShowCalendar] = useState(false);
  const [useExactDate, setUseExactDate] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear());
  const [isEstimatingBasis, setIsEstimatingBasis] = useState(false);
  const [basisMessage, setBasisMessage] = useState('Month and year are enough. We average available daily metal prices.');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [showPurityPicker, setShowPurityPicker] = useState(false);

  const currentDate = new Date();
  const currentMonthIndex = currentDate.getMonth();
  const currentYear = currentDate.getFullYear();
  const day = [currentYear, String(currentMonthIndex + 1).padStart(2, '0'), String(currentDate.getDate()).padStart(2, '0')].join('-');
  const monthEndDate = selectedYear === currentYear && selectedMonth === currentMonthIndex
    ? day : getMonthEndDate(selectedYear, selectedMonth);
  const effectivePurchaseDate = useExactDate && purchaseDate.trim() ? purchaseDate.trim() : monthEndDate;

  const inputs = JSON.stringify([effectivePurchaseDate, useExactDate, weight, purity, settings.weightUnit, currency]);
  React.useEffect(() => {
    generation.current++;
    setIsEstimatingBasis(false);
    if (estimate && estimate.key !== inputs) {
      setPurchasePrice('');
      setEstimate(undefined);
      setBasisMessage('Details changed. Estimate again or enter your receipt.');
    }
  }, [inputs, estimate]);

  const handleSave = () => {
    if (isEstimatingBasis || (estimate && estimate.key !== inputs)) return;
    if (!Number.isFinite(Number(purchasePrice)) || Number(purchasePrice) < 0)
      return Alert.alert('Check price', 'Enter a positive amount or leave it blank.');
    if (!name.trim()) {
      Alert.alert('Required', 'Please enter an item name');
      return;
    }
    if (!weight.trim() || !Number.isFinite(Number(weight)) || Number(weight) <= 0) {
      Alert.alert('Required', 'Please enter a valid weight');
      return;
    }
    if (useExactDate && !isValidIsoDate(purchaseDate.trim())) {
      Alert.alert('Check date', 'Use YYYY-MM-DD for an exact purchase date, or switch back to month and year.');
      return;
    }
    if (isFutureIsoDate(effectivePurchaseDate)) {
      Alert.alert('Check date', 'Choose a purchase date that has already happened.');
      return;
    }

    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const itemData: Omit<GoldItem, 'id' | 'createdAt' | 'updatedAt'> = {
      name: name.trim(),
      category,
      weight: Number(weight),
      weightUnit: settings.weightUnit,
      purity,
      purchasePrice: purchasePrice ? Number(purchasePrice) : 0,
      purchaseDate: effectivePurchaseDate,
      purchaseCurrency: currency,
      purchasePrecision: useExactDate ? 'day' : 'month',
      basisSource: estimate ? 'estimate' : 'receipt',
      purchaseFx: estimate?.fx,
      quoteDate: estimate?.day,
      location: location.trim(),
      photos: [],
      notes: notes.trim(),
      status: 'active',
    };

    addItem(itemData);
    console.log('[AddItem] Item saved:', itemData.name);
    router.back();
  };

  const handleEstimateCostBasis = async () => {
    const numericWeight = Number(weight);
    if (!Number.isFinite(numericWeight) || numericWeight <= 0) {
      Alert.alert('Weight first', 'Add the item weight so SonaKeep can estimate the cost basis.');
      return;
    }
    if (useExactDate && !isValidIsoDate(purchaseDate.trim())) {
      Alert.alert('Check date', 'Use YYYY-MM-DD for an exact purchase date, or estimate from month and year.');
      return;
    }
    if (isFutureIsoDate(effectivePurchaseDate)) {
      Alert.alert('Check date', 'Choose a purchase date that has already happened.');
      return;
    }

    if (purchasePrice && !estimate) {
      Alert.alert('Receipt entered', 'Clear the manual price first to replace it with an estimate.');
      return;
    }
    const token = ++generation.current;
    const basisDate = effectivePurchaseDate;
    setIsEstimatingBasis(true);
    setBasisMessage(`Looking up gold for ${useExactDate ? basisDate : basisDate.slice(0, 7)}…`);

    try {
      const historicalRate = await getHistoricalGoldRate(basisDate, currency, !useExactDate);
      if (token !== generation.current) return;
      const reference = historicalRate.lastUpdated.slice(0, useExactDate ? 10 : 7);
      setEstimate({ key: inputs, day: reference, fx: historicalRate.exchange });
      const weightInGrams = settings.weightUnit === 'ounces' ? numericWeight * GRAMS_PER_OUNCE : numericWeight;
      const estimatedPrice = weightInGrams * historicalRate.rates[purity];
      setPurchasePrice(estimatedPrice.toFixed(2));
      setBasisMessage(`Estimated ${formatCurrency(estimatedPrice, currency)} from the ${reference} average for ${purity} gold.`);
      if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      if (token !== generation.current) return;
      setBasisMessage(useExactDate
        ? 'No matching price available. Try month and year, or enter the receipt amount.'
        : 'No reliable monthly estimate available. Enter a receipt amount or leave it blank.');
    } finally {
      if (token === generation.current) setIsEstimatingBasis(false);
    }
  };

  const currencySymbol = CURRENCIES.find((c) => c.value === currency)?.symbol ?? '$';
  const weightAbbr = settings.weightUnit === 'grams' ? 'g' : 'oz';

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.closeBtn} onPress={() => router.back()}>
            <X size={20} color={Colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Add Item</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.section}>
            <Text style={styles.label}>CATEGORY</Text>
            <View style={styles.categoryRow}>
              {CATEGORIES.map((cat) => {
                const isSelected = category === cat.value;
                return (
                  <TouchableOpacity
                    key={cat.value}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: isSelected }}
                    style={[styles.categoryChip, isSelected && styles.categoryChipActive]}
                    onPress={() => {
                      setCategory(cat.value);
                      if (Platform.OS !== 'web') Haptics.selectionAsync();
                    }}
                  >
                    <ChoiceArt kind={cat.value} selected={isSelected} />
                    <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.categoryChipText, isSelected && styles.categoryChipTextActive]}>
                      {cat.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>ITEM NAME *</Text>
            <TextInput
              style={styles.input}
              placeholder={{ jewelry: 'e.g. Wedding jhumkas', coin: 'e.g. Diwali coin', bar: 'e.g. 50 g bullion', heirloom: 'e.g. Nani’s pendant' }[category]}
              placeholderTextColor={Colors.textTertiary}
              value={name}
              onChangeText={setName}
              testID="item-name-input"
            />
          </View>

          <View style={styles.row}>
            <View style={[styles.section, styles.flex]}>
              <Text style={styles.label}>WEIGHT ({weightAbbr}) *</Text>
              <TextInput
                style={styles.input}
                placeholder="0.00"
                placeholderTextColor={Colors.textTertiary}
                value={weight}
                onChangeText={setWeight}
                keyboardType="decimal-pad"
                testID="item-weight-input"
              />
            </View>
            <View style={[styles.section, styles.flex]}>
              <Text style={styles.label}>PURITY</Text>
              <TouchableOpacity
                style={styles.pickerBtn}
                onPress={() => setShowPurityPicker(!showPurityPicker)}
              >
                <Text style={styles.pickerText}>{purity}</Text>
                <ChevronDown size={16} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          {showPurityPicker && (
            <View style={styles.purityOptions}>
              {PURITIES.map((p) => (
                <TouchableOpacity
                  key={p.value}
                  style={[styles.purityOption, purity === p.value && styles.purityOptionActive]}
                  onPress={() => {
                    setPurity(p.value);
                    setShowPurityPicker(false);
                    if (Platform.OS !== 'web') Haptics.selectionAsync();
                  }}
                >
                  <Text style={[styles.purityOptionText, purity === p.value && styles.purityOptionTextActive]}>
                    {p.label}
                  </Text>
                  {purity === p.value && <Check size={16} color={Colors.gold} />}
                </TouchableOpacity>
              ))}
            </View>
          )}

          <View style={styles.section}>
            <Text style={styles.label}>PURCHASE PERIOD</Text>
            <View style={styles.basisCard}>
              <View style={styles.basisIntroRow}>
                <View style={styles.basisIconWrap}>
                  <Calendar size={16} color={Colors.gold} />
                </View>
                <View style={styles.basisIntroText}>
                  <Text style={styles.basisTitle}>Month and year are enough.</Text>
                  <Text style={styles.basisCopy}>
                    Monthly estimates use at least 12 daily prices. Exact dates use that day’s average.
                  </Text>
                </View>
              </View>

              <View style={styles.dateModeRow}>
                <TouchableOpacity
                  style={[styles.dateModeBtn, !useExactDate && styles.dateModeBtnActive]}
                  onPress={() => setUseExactDate(false)}
                >
                  <Text style={[styles.dateModeText, !useExactDate && styles.dateModeTextActive]}>Month/year</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.dateModeBtn, useExactDate && styles.dateModeBtnActive]}
                  onPress={() => { setUseExactDate(true); setShowCalendar(true); }}
                >
                  <Text style={[styles.dateModeText, useExactDate && styles.dateModeTextActive]}>Exact date</Text>
                </TouchableOpacity>
              </View>

              {useExactDate && (
                <>
                  <View style={styles.inputWithIcon}>
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Toggle purchase calendar"
                      onPress={() => setShowCalendar(!showCalendar)} style={{ paddingVertical: 12, paddingRight: 12 }}>
                      <Calendar size={20} color={Colors.action} />
                    </TouchableOpacity>
                    <TextInput
                      style={styles.inputInner}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={Colors.textTertiary}
                      value={purchaseDate}
                      onChangeText={setPurchaseDate}
                    />
                  </View>
                </>
              )}
              {(!useExactDate || showCalendar) && (
                <>
                  <View style={styles.yearStepper}>
                    <TouchableOpacity
                      style={styles.yearBtn}
                      onPress={() => setSelectedYear((year) => Math.max(1900, year - 1))}
                    >
                      <Text style={styles.yearBtnText}>-</Text>
                    </TouchableOpacity>
                    <Text style={styles.yearText}>{selectedYear}</Text>
                    <TouchableOpacity
                      style={styles.yearBtn}
                      onPress={() => {
                        setSelectedYear((year) => {
                          const nextYear = Math.min(currentYear, year + 1);
                          if (nextYear === currentYear && selectedMonth > currentMonthIndex) {
                            setSelectedMonth(currentMonthIndex);
                          }
                          return nextYear;
                        });
                      }}
                    >
                      <Text style={styles.yearBtnText}>+</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.monthGrid}>
                    {MONTHS.map((month, index) => {
                      const isSelected = selectedMonth === index;
                      const isFutureMonth = selectedYear === currentYear && index > currentMonthIndex;
                      return (
                        <TouchableOpacity
                          key={month}
                          style={[
                            styles.monthChip,
                            isSelected && styles.monthChipActive,
                            isFutureMonth && styles.monthChipDisabled,
                          ]}
                          onPress={() => setSelectedMonth(index)}
                          disabled={isFutureMonth}
                        >
                          <Text
                            style={[
                              styles.monthChipText,
                              isSelected && styles.monthChipTextActive,
                              isFutureMonth && styles.monthChipTextDisabled,
                            ]}
                          >
                            {month}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  {useExactDate ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 }}>
                      {['S','M','T','W','T','F','S'].map((label, i) => (
                        <Text key={i} style={{ width: '14.285%', textAlign: 'center', color: Colors.textSecondary }}>{label}</Text>
                      ))}
                      {Array.from({ length: new Date(selectedYear, selectedMonth, 1).getDay() }, (_, i) => (
                        <View key={'space' + i} style={{ width: '14.285%' }} />
                      ))}
                      {Array.from({ length: new Date(selectedYear, selectedMonth + 1, 0).getDate() }, (_, i) => {
                        const iso = monthEndDate.slice(0, 8) + String(i + 1).padStart(2, '0');
                        const selected = purchaseDate === iso;
                        return (
                          <TouchableOpacity key={iso} accessibilityRole="button" accessibilityLabel={iso}
                            accessibilityState={{ selected, disabled: iso > day }} disabled={iso > day}
                            onPress={() => { setPurchaseDate(iso); setShowCalendar(false); }}
                            style={{ width: '14.285%', minHeight: 42, justifyContent: 'center', alignItems: 'center',
                              borderRadius: 12, backgroundColor: selected ? Colors.goldMuted : 'transparent', opacity: iso > day ? 0.35 : 1 }}>
                            <Text style={{ color: Colors.textPrimary }}>{i + 1}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  ) : <Text style={styles.basisHint}>Reference month: {monthEndDate.slice(0, 7)}</Text>}
                </>
              )}

              <TouchableOpacity
                style={[styles.estimateButton, isEstimatingBasis && styles.estimateButtonDisabled]}
                onPress={handleEstimateCostBasis}
                disabled={isEstimatingBasis}
              >
                <Text style={styles.estimateButtonText}>
                  {isEstimatingBasis ? 'Estimating...' : 'Estimate cost basis'}
                </Text>
              </TouchableOpacity>
              <Text style={styles.basisMessage}>{basisMessage}</Text>
            </View>
          </View>

          <View style={styles.section}>
            <View style={styles.categoryRow}>
              {CURRENCIES.map(c => (
                <TouchableOpacity key={c.value}
                  style={[styles.categoryChip, currency === c.value && styles.categoryChipActive]}
                  onPress={() => setCurrency(c.value)}>
                  <Text>{c.value}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>PURCHASE PRICE ({currencySymbol})</Text>
            <TextInput
              style={styles.input}
              placeholder="0.00"
              placeholderTextColor={Colors.textTertiary}
              value={purchasePrice}
              onChangeText={value => {
                generation.current++;
                setIsEstimatingBasis(false);
                setEstimate(undefined);
                setPurchasePrice(value);
                setBasisMessage('Manual purchase amount');
              }}
              keyboardType="decimal-pad"
            />
            <Text style={styles.fieldNote}>Auto-estimated when possible, editable when you know the actual bill.</Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>STORAGE LOCATION</Text>
            <View style={styles.inputWithIcon}>
              <MapPin size={16} color={Colors.textTertiary} />
              <TextInput
                style={styles.inputInner}
                placeholder="e.g. Home Safe, Bank Locker"
                placeholderTextColor={Colors.textTertiary}
                value={location}
                onChangeText={setLocation}
              />
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>NOTES</Text>
            <View style={styles.inputWithIcon}>
              <FileText size={16} color={Colors.textTertiary} style={{ marginTop: 2 }} />
              <TextInput
                style={[styles.inputInner, styles.textArea]}
                placeholder="Additional details, markings, etc."
                placeholderTextColor={Colors.textTertiary}
                value={notes}
                onChangeText={setNotes}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />
            </View>
          </View>

          <SoftPress style={styles.saveButton} onPress={handleSave} testID="save-item-button">
            <Text style={styles.saveButtonText}>Add to Collection</Text>
          </SoftPress>

          <View style={{ height: 40 }} />
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.cardBorder,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: Colors.radiusMd,
    backgroundColor: Colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  headerTitle: {
    fontFamily: Colors.fontDisplay,
    fontSize: 21,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: 0,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  section: {
    marginBottom: 20,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 8,
    letterSpacing: 0.45,
  },
  categoryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  categoryChip: {
    flex: 1, alignItems: 'center', paddingHorizontal: 2, paddingVertical: 8,
    gap: 4, backgroundColor: Colors.card, borderColor: Colors.cardBorder,
    borderWidth: 1.5, borderRadius: Colors.radiusMd,
  },
  categoryChipActive: {
    backgroundColor: Colors.goldMuted,
    borderColor: Colors.gold,
  },
  categoryChipText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
  },
  categoryChipTextActive: {
    color: Colors.gold,
    fontWeight: '600' as const,
  },
  input: {
    backgroundColor: Colors.card,
    borderRadius: Colors.radiusLg,
    padding: 14,
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.textPrimary,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  inputWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    borderRadius: Colors.radiusLg,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    gap: 10,
  },
  inputInner: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.textPrimary,
  },
  textArea: {
    minHeight: 70,
  },
  fieldNote: {
    fontSize: 11,
    fontWeight: '500' as const,
    color: Colors.textTertiary,
    marginTop: 8,
    lineHeight: 16,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  pickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.card,
    borderRadius: Colors.radiusLg,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  pickerText: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.gold,
  },
  purityOptions: {
    backgroundColor: Colors.card,
    borderRadius: Colors.radiusLg,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    overflow: 'hidden',
  },
  purityOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.cardBorder,
    borderRadius: 22,
  },
  purityOptionActive: {
    backgroundColor: Colors.goldSubtle,
  },
  purityOptionText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
  },
  purityOptionTextActive: {
    color: Colors.gold,
    fontWeight: '600' as const,
  },
  basisCard: {
    backgroundColor: Colors.card,
    borderRadius: Colors.radiusLg,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    padding: 14,
  },
  basisIntroRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },
  basisIconWrap: {
    width: 34,
    height: 34,
    borderRadius: Colors.radiusMd,
    backgroundColor: Colors.goldSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  basisIntroText: {
    flex: 1,
    minWidth: 0,
  },
  basisTitle: {
    fontFamily: Colors.fontDisplay,
    fontSize: 18,
    fontWeight: '500' as const,
    color: Colors.textPrimary,
    letterSpacing: 0,
  },
  basisCopy: {
    fontSize: 12,
    fontWeight: '500' as const,
    color: Colors.textSecondary,
    lineHeight: 18,
    marginTop: 3,
  },
  dateModeRow: {
    flexDirection: 'row',
    backgroundColor: Colors.goldSubtle,
    borderRadius: Colors.radiusMd,
    padding: 3,
    marginBottom: 14,
  },
  dateModeBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: Colors.radiusMd,
  },
  dateModeBtnActive: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  dateModeText: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: Colors.textTertiary,
  },
  dateModeTextActive: {
    color: Colors.textPrimary,
  },
  yearStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  yearBtn: {
    width: 38,
    height: 34,
    borderRadius: Colors.radiusMd,
    backgroundColor: Colors.goldSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  yearBtnText: {
    fontSize: 18,
    fontWeight: '600' as const,
    color: Colors.goldDark,
  },
  yearText: {
    fontFamily: Colors.fontNumber,
    fontSize: 24,
    fontWeight: '500' as const,
    color: Colors.textPrimary,
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  monthChip: {
    width: '23%' as any,
    minWidth: 58,
    flexGrow: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    backgroundColor: Colors.background,
  },
  monthChipActive: {
    backgroundColor: Colors.goldMuted,
    borderColor: Colors.gold,
  },
  monthChipDisabled: {
    opacity: 0.38,
  },
  monthChipText: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: Colors.textSecondary,
  },
  monthChipTextActive: {
    color: Colors.goldDark,
  },
  monthChipTextDisabled: {
    color: Colors.textTertiary,
  },
  basisHint: {
    fontSize: 11,
    fontWeight: '600' as const,
    color: Colors.textTertiary,
    marginTop: 10,
    lineHeight: 16,
  },
  estimateButton: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.textPrimary,
    borderRadius: Colors.radiusMd,
    paddingVertical: 12,
    marginTop: 14,
  },
  estimateButtonDisabled: {
    opacity: 0.65,
  },
  estimateButtonText: {
    fontSize: 13,
    fontWeight: '700' as const,
    color: Colors.white,
    letterSpacing: 0.2,
  },
  basisMessage: {
    fontSize: 11,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
    lineHeight: 16,
    marginTop: 10,
  },
  saveButton: {
    backgroundColor: Colors.textPrimary,
    borderRadius: 28,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  saveButtonText: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.white,
    letterSpacing: 0.5,
  },
});
