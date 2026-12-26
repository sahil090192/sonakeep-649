import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient as Reflection } from 'expo-linear-gradient';
import { useReducedMotion } from './Motion';
import Svg, { Circle, Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';

// A ring of pear-shaped settings around a single cabochon.
function PetalSetting() {
  return (
    <G>
      {Array.from({ length: 8 }, (_, i) => (
        <G key={i} transform={`rotate(${i * 45} 62 64)`}>
          <Path d="M62 25C50 39 52 47 62 54C72 47 74 39 62 25Z"
            fill="#A25F17" stroke="#FFF2B0" strokeWidth="1.3" />
          <Path d="M62 30Q50 44 62 51Q74 44 62 30Z" fill="url(#face)" />
          <Path d="M62 31L62 49L57 43Z" fill="#FFFAE1" opacity={0.85} />
          <Circle cx="75" cy="33" r="2" fill="#985115" stroke="#FFF0AE" />
        </G>
      ))}
      <Circle cx="62" cy="64" r="10" fill="#B7791C" stroke="#FFF5CA" strokeWidth="1.6" />
      <Circle cx="62" cy="64" r="7.5" fill="#941339" />
      <Path d="M55 64L62 57L66 62L62 67Z" fill="#E74959" />
      <Circle cx="60" cy="61" r="1.6" fill="#FFCFB8" />
    </G>
  );
}

// Offset rims give the coin depth without a bitmap or native shadow.
function CoinFace({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 128 128" accessible={false}>
      <Defs>
        <LinearGradient id="face" x1="0%" y1="0%" x2="90%" y2="100%">
          {['#B16D13', '#FFDE77', '#FFF1BC', '#DA9521', '#FCE298'].map((color, i) =>
            <Stop key={color} offset={i / 4} stopColor={color} />
          )}
        </LinearGradient>
        <LinearGradient id="edge" x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0" stopColor="#FFD780" />
          <Stop offset="0.6" stopColor="#875018" />
          <Stop offset="1" stopColor="#E5B459" />
        </LinearGradient>
      </Defs>
      <G transform="rotate(24 64 64) translate(12 0) scale(.8 1)">
        <Circle cx="70" cy="64" r="55" fill="url(#edge)" />
        <Circle cx="62" cy="64" r="55" fill="url(#face)" stroke="#FFE6A2" />
        <Circle cx="62" cy="64" r="49" stroke="#A16619" strokeWidth="5" strokeDasharray="1 3" opacity=".62" fill="none" />
        <Circle cx="62" cy="64" r="44" stroke="#FFF6CC" strokeWidth="2" fill="none" />
        <Circle cx="62" cy="64" r="42" stroke="#B47828" fill="none" />
        <PetalSetting />
      </G>
    </Svg>
  );
}

// Mirror the SVG face transform so the reflection stays inside the inner rim.
export default function MintedGold({ size = 112 }: { size?: number }) {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;
  const running = useRef(false);
  const unit = size / 128;

  useEffect(() => {
    if (reduced) progress.setValue(0);
    return () => {
      progress.stopAnimation();
      running.current = false;
    };
  }, [progress, reduced]);

  const glint = React.useCallback(() => {
    if (reduced || running.current) return;
    running.current = true;
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: 540,
      easing: Easing.bezier(0.3, 0.05, 0.25, 1),
      useNativeDriver: true,
    }).start(() => { running.current = false; });
  }, [progress, reduced]);

  const introduced = useRef(false);
  useEffect(() => {
    if (reduced || introduced.current) return;
    const timer = setTimeout(() => {
      introduced.current = true;
      glint();
    }, 650);
    return () => clearTimeout(timer);
  }, [glint, reduced]);

  return (
    <Pressable accessible={false} onHoverIn={glint} onPressIn={glint} style={{ width: size, height: size }}>
      <Animated.View pointerEvents="none" style={{
        transform: [{ rotate: progress.interpolate({
          inputRange: [0, 0.42, 1], outputRange: ['0deg', '-3deg', '0deg'],
        }) }],
      }}>
        <CoinFace size={size} />
        {!reduced && (
          <View style={[StyleSheet.absoluteFill, { transform: [{ rotate: '24deg' }] }]}>
            <View style={{
              position: 'absolute', left: 8.6 * unit, top: 11 * unit,
              width: 106 * unit, height: 106 * unit, borderRadius: 53 * unit,
              overflow: 'hidden', transform: [{ scaleX: 0.8 }],
            }}>
              <Animated.View style={{
                width: 45 * unit, height: 130 * unit, top: -12 * unit,
                transform: [{ translateX: progress.interpolate({
                  inputRange: [0, 1], outputRange: [-60 * unit, 120 * unit],
                }) }, { rotate: '8deg' }],
              }}>
                <Reflection style={StyleSheet.absoluteFill} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                  colors={['#FFFFFF00', '#FFFDE65C', '#FFFFFF94', '#FFFDE62B', '#FFFFFF00']}
                  locations={[0, 0.4, 0.48, 0.7, 1]} />
              </Animated.View>
            </View>
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
}
