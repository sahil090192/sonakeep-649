import { GoldArt } from '@/components/GoldArt';
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Platform,
  TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  Pencil,
  Trash2,
  MapPin,
  Calendar,
  Weight,
  ShieldCheck,
  Tag,
  FileText,
  TrendingUp,
  TrendingDown,
  Check,
  X,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useGold, useItemById } from '@/contexts/GoldContext';
import { getHistoricalGoldRate } from '@/utils/goldRateService';
import { basisIn, formatCurrency, formatWeight, getItemCurrentValue, getItemDailyChange } from '@/utils/calculations';
import { CATEGORIES, PURITIES } from '@/constants/goldData';
import { Currency, GoldPurity, GoldCategory } from '@/types/gold';

export default function ItemDetailScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = useItemById(id ?? '');
  const { settings, updateItem, deleteItem, rateData, liveRates, dailyChangePerGram24K } = useGold();
  const [isEditing, setIsEditing] = useState(false);

  const [editName, setEditName] = useState('');
  const [editWeight, setEditWeight] = useState('');
  const [editPurity, setEditPurity] = useState<GoldPurity>('22K');
  const [editCategory, setEditCategory] = useState<GoldCategory>('jewelry');
  const [editLocation, setEditLocation] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editCurrency, setEditCurrency] = useState<Currency>();
  const [editPurchasePrice, setEditPurchasePrice] = useState('');

  React.useEffect(() => {
    if (item) {
      setEditName(item.name);
      setEditWeight(String(item.weight));
      setEditPurity(item.purity);
      setEditCategory(item.category);
      setEditLocation(item.location);
      setEditNotes(item.notes);
      setEditPurchasePrice(String(item.purchasePrice));
      setEditCurrency(item.purchaseCurrency);
    }
  }, [item]);

  if (!item) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <View style={styles.headerBar}>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} testID="item-detail-back-button">
            <ArrowLeft size={20} color={Colors.textPrimary} />
          </TouchableOpacity>
        </View>
        <View style={styles.notFound}>
          <Text style={styles.notFoundText}>Item not found</Text>
        </View>
      </View>
    );
  }

  const currentValue = getItemCurrentValue(item, settings.currency, liveRates);
  const dailyChange = getItemDailyChange(item, settings.currency, dailyChangePerGram24K);
  const isPositive = dailyChange >= 0;
  const catInfo = CATEGORIES.find((c) => c.value === item.category);
  const basis = basisIn(item, settings.currency);
  const gainLoss = currentValue - (basis ?? 0);
  const gainLossPercent = basis ? (gainLoss / basis) * 100 : 0;

  const handleDelete = () => {
    Alert.alert(
      'Delete Item',
      `Are you sure you want to delete "${item.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            deleteItem(item.id);
            router.back();
          },
        },
      ]
    );
  };

  const handleSaveEdit = () => {
    if (!editName.trim()) {
      Alert.alert('Required', 'Item name cannot be empty');
      return;
    }
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const amount = Number(editPurchasePrice);
    if (!Number.isFinite(amount) || amount < 0 || !Number.isFinite(Number(editWeight)) || Number(editWeight) <= 0)
      return Alert.alert('Check weight and price');
    if (amount && !editCurrency) return Alert.alert('Confirm the original purchase currency');
    const changed = amount !== item.purchasePrice || editCurrency !== item.purchaseCurrency;
    if (item.basisSource === 'estimate' && !changed && (Number(editWeight) !== item.weight || editPurity !== item.purity))
      return Alert.alert('Estimate no longer valid', 'Clear the estimated price or replace it with your receipt.');
    updateItem(item.id, {
      name: editName.trim(),
      weight: Number(editWeight) || item.weight,
      purity: editPurity,
      category: editCategory,
      location: editLocation.trim(),
      notes: editNotes.trim(),
      purchasePrice: amount,
      purchaseCurrency: editCurrency,
      basisSource: changed ? 'confirmed' : item.basisSource,
      // A receipt must never inherit the metal-weighted FX of an estimate.
      purchaseFx: changed ? undefined : item.purchaseFx,
      quoteDate: changed ? undefined : item.quoteDate,
    });
    setIsEditing(false);
  };

  const handleMarkSold = () => {
    Alert.alert(
      'Mark as Sold',
      `Mark "${item.name}" as sold?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark Sold',
          onPress: () => {
            updateItem(item.id, { status: 'sold' });
            router.back();
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.headerBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} testID="item-detail-back-button">
          <ArrowLeft size={20} color={Colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerActions}>
          {isEditing ? (
            <>
              <TouchableOpacity style={styles.actionBtn} onPress={() => setIsEditing(false)} testID="item-detail-cancel-edit-button">
                <X size={18} color={Colors.textSecondary} />
              </TouchableOpacity>
              <TouchableOpacity style={[styles.actionBtn, styles.saveBtn]} onPress={handleSaveEdit} testID="item-detail-save-edit-button">
                <Check size={18} color={Colors.white} />
              </TouchableOpacity>
            </>
          ) : (
            <>
              <TouchableOpacity style={styles.actionBtn} onPress={() => setIsEditing(true)} testID="item-detail-edit-button">
                <Pencil size={18} color={Colors.gold} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.actionBtn} onPress={handleDelete} testID="item-detail-delete-button">
                <Trash2 size={18} color={Colors.red} />
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <View style={styles.heroSection}>
          <View style={styles.heroIcon}>
            <GoldArt kind={item.category} size={66} />
          </View>
          {isEditing ? (
            <TextInput
              style={styles.heroNameInput}
              value={editName}
              onChangeText={setEditName}
              autoFocus
              testID="item-detail-name-input"
            />
          ) : (
            <Text style={styles.heroName}>{item.name}</Text>
          )}
          <Text style={styles.heroCat}>{catInfo?.label} · {item.purity}</Text>
        </View>

        <View style={styles.valueCard}>
          <View style={styles.valueAccent} />
          <View style={styles.valueRow}>
            <View>
              <Text style={styles.valueLabel}>{rateData?.source === 'manual' ? 'LOCAL RATE VALUE' : 'CURRENT VALUE'}</Text>
              <Text style={styles.valueAmount}>
                {settings.privacyMode ? '••••••' : formatCurrency(currentValue, settings.currency)}
              </Text>
            </View>
            {liveRates && Number.isFinite(dailyChange) && !settings.privacyMode && <View style={styles.valueRight}>
              <View style={[styles.changeBadge, isPositive ? styles.changeBadgeGreen : styles.changeBadgeRed]}>
                {isPositive ? <TrendingUp size={12} color={Colors.green} /> : <TrendingDown size={12} color={Colors.red} />}
                <Text style={[styles.changeVal, isPositive ? { color: Colors.green } : { color: Colors.red }]}>
                  {isPositive ? '+' : ''}{dailyChange.toFixed(2)}
                </Text>
              </View>
              <Text style={styles.changeSub}>vs prior UTC average</Text>
            </View>}
          </View>
          {liveRates && !settings.privacyMode && basis !== null && (
            <View style={styles.gainRow}>
              <Text style={styles.gainLabel}>Total P/L from purchase</Text>
              <Text style={[styles.gainValue, gainLoss >= 0 ? { color: Colors.green } : { color: Colors.red }]}>
                {gainLoss >= 0 ? '+' : '−'}{formatCurrency(Math.abs(gainLoss), settings.currency)} ({gainLossPercent.toFixed(1)}%)
              </Text>
            </View>
          )}
        </View>

        <View style={styles.detailsSection}>
          <Text style={styles.detailsSectionTitle}>DETAILS</Text>

          {isEditing ? (
            <View style={styles.editFields}>
              <View style={styles.editRow}>
                <Text style={styles.editLabel}>WEIGHT</Text>
                <TextInput
                  style={styles.editInput}
                  value={editWeight}
                  onChangeText={setEditWeight}
                  keyboardType="decimal-pad"
                  testID="item-detail-weight-input"
                />
              </View>
              <View style={styles.editRow}>
                <Text style={styles.editLabel}>ORIGINAL CURRENCY</Text>
                <View style={{ flexDirection: 'row', gap: 20 }}>
                  {(['USD', 'INR', 'AED'] as const).map(c => (
                    <TouchableOpacity key={c} onPress={() => setEditCurrency(c)} style={{ paddingVertical: 10 }}>
                      <Text>{editCurrency === c ? '✓ ' : ''}{c}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <Text style={styles.editLabel}>PURCHASE PRICE</Text>
                <TextInput
                  style={styles.editInput}
                  value={editPurchasePrice}
                  onChangeText={setEditPurchasePrice}
                  keyboardType="decimal-pad"
                  testID="item-detail-purchase-price-input"
                />
              </View>
              <View style={styles.editRow}>
                <Text style={styles.editLabel}>LOCATION</Text>
                <TextInput
                  style={styles.editInput}
                  value={editLocation}
                  onChangeText={setEditLocation}
                  testID="item-detail-location-input"
                />
              </View>
              <View style={styles.editRow}>
                <Text style={styles.editLabel}>NOTES</Text>
                <TextInput
                  style={[styles.editInput, { minHeight: 60 }]}
                  value={editNotes}
                  onChangeText={setEditNotes}
                  multiline
                  testID="item-detail-notes-input"
                />
              </View>
            </View>
          ) : (
            <>
              <DetailRow icon={<Weight size={16} color={Colors.gold} />} label="Weight" value={formatWeight(item.weight, item.weightUnit)} />
              <DetailRow icon={<ShieldCheck size={16} color={Colors.gold} />} label="Purity" value={`${item.purity} (${(PURITIES.find(p => p.value === item.purity)?.factor ?? 0) * 100}%)`} />
              <DetailRow icon={<Tag size={16} color={Colors.gold} />} label={item.basisSource === 'estimate' ? 'Metal estimate' : 'Purchase price'} value={settings.privacyMode ? '••••' : !item.purchasePrice ? 'Not set' : item.purchaseCurrency ? formatCurrency(item.purchasePrice, item.purchaseCurrency) : 'Edit to confirm currency'} />
              <DetailRow icon={<Calendar size={16} color={Colors.gold} />} label="Purchase Date" value={item.purchasePrecision === 'month' ? item.purchaseDate.slice(0, 7) : item.purchaseDate || 'Not set'} />
              {!!item.quoteDate && <DetailRow icon={<Calendar size={16} color={Colors.gold} />} label="Reference period" value={item.quoteDate} />}
              {!settings.privacyMode && item.purchasePrice > 0 && item.purchaseCurrency && basis === null && (
                <TouchableOpacity style={{ paddingVertical: 14 }} onPress={async () => {
                  try {
                    const q = await getHistoricalGoldRate(item.purchaseDate, item.purchaseCurrency!, item.purchasePrecision === 'month');
                    updateItem(item.id, { purchaseFx: item.basisSource === 'estimate' ? q.exchange : q.receiptExchange, quoteDate: q.lastUpdated.slice(0, item.purchasePrecision === 'month' ? 7 : 10) });
                  } catch {
                    Alert.alert('Historical FX unavailable', 'The original amount is preserved. This item is excluded from converted gains.');
                  }
                }}>
                  <Text style={{ color: Colors.action }}>Load historical FX for {item.purchasePrecision === 'month' ? item.purchaseDate.slice(0,7) : item.purchaseDate}</Text>
                </TouchableOpacity>
              )}
              <DetailRow icon={<MapPin size={16} color={Colors.gold} />} label="Location" value={item.location || 'Not set'} />
              {item.notes ? <DetailRow icon={<FileText size={16} color={Colors.gold} />} label="Notes" value={item.notes} /> : null}
            </>
          )}
        </View>

        {!isEditing && item.status === 'active' && (
          <TouchableOpacity style={styles.soldBtn} onPress={handleMarkSold} testID="item-detail-mark-sold-button">
            <Text style={styles.soldBtnText}>Mark as Sold</Text>
          </TouchableOpacity>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

function DetailRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <View style={styles.detailLeft}>
        <View style={styles.detailIcon}>{icon}</View>
        <Text style={styles.detailLabel}>{label}</Text>
      </View>
      <Text style={styles.detailValue} numberOfLines={2}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  headerBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: Colors.radiusMd,
    backgroundColor: Colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  actionBtn: {
    width: 40,
    height: 40,
    borderRadius: Colors.radiusMd,
    backgroundColor: Colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  saveBtn: {
    backgroundColor: Colors.textPrimary,
    borderColor: Colors.gold,
    borderRadius: 28,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  heroSection: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  heroIcon: {
    width: 72,
    height: 72,
    borderRadius: 50,
    backgroundColor: Colors.goldSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  heroName: {
    fontFamily: Colors.fontDisplay,
    fontSize: 29,
    fontWeight: '700',
    color: Colors.textPrimary,
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  heroNameInput: {
    fontFamily: Colors.fontDisplay,
    fontSize: 34,
    fontWeight: '500' as const,
    color: Colors.textPrimary,
    textAlign: 'center',
    borderBottomWidth: 2,
    borderBottomColor: Colors.gold,
    paddingBottom: 4,
    minWidth: 200,
  },
  heroCat: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
    marginTop: 4,
    letterSpacing: 0.3,
  },
  valueCard: {
    backgroundColor: Colors.peach,
    borderRadius: Colors.radiusLg,
    padding: 18,
    marginBottom: 20,
    borderWidth: 0,
    borderColor: Colors.cardBorder,
    position: 'relative',
    overflow: 'hidden',
  },
  valueAccent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 0,
    backgroundColor: Colors.gold,
  },
  valueRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  valueLabel: {
    fontSize: 10,
    fontWeight: '500' as const,
    color: Colors.textTertiary,
    letterSpacing: 0.45,
  },
  valueAmount: {
    fontFamily: Colors.fontNumber,
    fontSize: 38,
    fontWeight: '500' as const,
    color: Colors.textPrimary,
    marginTop: 4,
    letterSpacing: -0.5,
  },
  valueRight: {
    alignItems: 'flex-end',
  },
  changeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Colors.radiusMd,
  },
  changeBadgeGreen: {
    backgroundColor: Colors.greenMuted,
  },
  changeBadgeRed: {
    backgroundColor: Colors.redMuted,
  },
  changeVal: {
    fontSize: 12,
    fontWeight: '700' as const,
  },
  changeSub: {
    fontSize: 10,
    fontWeight: '500' as const,
    color: Colors.textTertiary,
    marginTop: 4,
  },
  gainRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 0.5,
    borderTopColor: Colors.cardBorder,
  },
  gainLabel: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
  },
  gainValue: {
    fontSize: 14,
    fontWeight: '600' as const,
  },
  detailsSection: {
    marginBottom: 20,
  },
  detailsSectionTitle: {
    fontSize: 12,
    fontWeight: '500' as const,
    color: Colors.textSecondary,
    marginBottom: 14,
    letterSpacing: 0.45,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.card,
    padding: 14,
    borderRadius: Colors.radiusLg,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  detailLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  detailIcon: {
    width: 32,
    height: 32,
    borderRadius: Colors.radiusMd,
    backgroundColor: Colors.goldSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailLabel: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.textPrimary,
    maxWidth: '45%' as any,
    textAlign: 'right' as const,
    letterSpacing: -0.2,
  },
  editFields: {
    gap: 12,
  },
  editRow: {
    gap: 6,
  },
  editLabel: {
    fontSize: 10,
    fontWeight: '500' as const,
    color: Colors.textTertiary,
    letterSpacing: 0.45,
  },
  editInput: {
    backgroundColor: Colors.card,
    borderRadius: Colors.radiusLg,
    padding: 12,
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.textPrimary,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
  },
  soldBtn: {
    backgroundColor: Colors.card,
    borderRadius: Colors.radiusMd,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  soldBtnText: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.textSecondary,
  },
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notFoundText: {
    fontSize: 16,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
  },
});
