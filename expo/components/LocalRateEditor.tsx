import React, { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Colors } from '@/constants/colors';
import { useGold } from '@/contexts/GoldContext';
import { parseLocalRate } from '@/utils/goldRateService';

export function LocalRateEditor() {
  const { settings, updateSettings, rateData } = useGold();
  const currency = settings.currency;
  const current = rateData?.source === 'manual';
  const [editing, setEditing] = useState(false);
  const [grams, setGrams] = useState<1 | 10>(1);
  const [amount, setAmount] = useState('');
  const perGram = parseLocalRate(amount, grams);
  const close = () => {
    Keyboard.dismiss();
    setEditing(false);
    setAmount('');
    setGrams(1);
  };
  const apply = (value?: number) => {
    const localRates = { ...settings.localRates };
    if (value) localRates[currency] = { perGram: value, savedAt: Date.now() };
    else delete localRates[currency];
    updateSettings({ localRates });
    close();
  };
  return (
    <View style={s.card}>
      <Text style={s.title}>{current ? 'Your local rate' : 'Have a jeweller’s quote?'}</Text>
      <Text style={s.help}>
        {current ? 'Fixed until you change it. ' : ''}
        Applies only to current {currency} values. Purchase history stays unchanged.
      </Text>
      {editing ? <>
        <Text style={s.label}>24K gold · {currency} before tax and making charges</Text>
        <View style={s.row}>
          {([1, 10] as const).map(g => (
            <Pressable key={g} accessibilityRole="radio" accessibilityState={{ checked: grams === g }}
              style={[s.button, grams === g && s.selected]} onPress={() => setGrams(g)}>
              <Text style={[s.action, grams === g && s.white]}>Per {g} g</Text>
            </Pressable>
          ))}
        </View>
        <TextInput autoFocus style={s.input} accessibilityLabel={currency + ' per ' + grams + ' grams'}
          keyboardType="decimal-pad" placeholder="Enter amount" placeholderTextColor={Colors.textTertiary}
          value={amount} onChangeText={setAmount} />
        <Text accessibilityLiveRegion="polite" style={s.help}>
          {perGram ? currency + ' ' + Number(perGram.toFixed(3)) + ' per gram' :
            'Enter a positive amount without commas, up to two decimal places.'}
        </Text>
        <View style={s.row}>
          <Pressable accessibilityRole="button" style={s.button} onPress={close}><Text style={s.action}>Cancel</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={!perGram} onPress={() => perGram && apply(perGram)}
            style={[s.button, s.selected, !perGram && { opacity: 0.45 }]}>
            <Text style={s.white}>Apply rate</Text>
          </Pressable>
        </View>
      </> : <View style={s.row}>
        <Pressable accessibilityRole="button" style={s.button} onPress={() => setEditing(true)}>
          <Text style={s.action}>{current ? 'Edit rate' : 'Set local rate'}</Text>
        </Pressable>
        {current && <Pressable accessibilityRole="button" style={s.button} onPress={() => apply()}>
          <Text style={s.action}>Use market rate</Text>
        </Pressable>}
      </View>}
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: Colors.card, padding: 16, gap: 10, borderRadius: Colors.radiusLg, marginBottom: 18 },
  title: { fontSize: 17, fontWeight: '700', color: Colors.textPrimary },
  help: { fontSize: 14, lineHeight: 20, color: Colors.textSecondary },
  label: { fontSize: 14, color: Colors.textPrimary, fontWeight: '600' },
  row: { flexDirection: 'row', gap: 8 },
  button: { flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', padding: 8,
    backgroundColor: Colors.goldSubtle, borderRadius: Colors.radiusSm },
  selected: { backgroundColor: Colors.goldDark },
  white: { color: Colors.white, fontWeight: '700' },
  action: { color: Colors.goldDark, fontWeight: '600', textAlign: 'center' },
  input: { borderWidth: 1, borderColor: Colors.inputBorder, borderRadius: Colors.radiusSm, padding: 12,
    fontSize: 20, fontVariant: ['tabular-nums'], color: Colors.textPrimary },
});
