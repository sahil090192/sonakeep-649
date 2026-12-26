import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';

const Reduced = createContext(true);
export function useReducedMotion() { return useContext(Reduced); }

const ease = Easing.out(Easing.cubic);

export function MotionProvider({ children }: React.PropsWithChildren) {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let pending = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      pending = false;
      setReduced(value);
    });
    AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (pending) setReduced(value);
    }).catch(() => {});
    return () => { pending = false; subscription.remove(); };
  }, []);
  return <Reduced.Provider value={reduced}>{children}</Reduced.Provider>;
}

const Button = Animated.createAnimatedComponent(Pressable);
type ButtonProps = Omit<PressableProps, 'style'> & { style: StyleProp<ViewStyle>; tilt?: number };

export function SoftPress({ style, tilt, onPressIn, onPressOut, ...props }: ButtonProps) {
  const reduced = useContext(Reduced);
  const amount = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) amount.setValue(0);
    return () => amount.stopAnimation();
  }, [amount, reduced]);
  function press(down: boolean) {
    if (reduced) return;
    Animated.timing(amount, {
      toValue: down ? 1 : 0, duration: down ? 90 : 160, easing: ease, useNativeDriver: true,
    }).start();
  }
  return (
    <Button accessibilityRole="button" {...props} onPressIn={event => { press(true); onPressIn?.(event); }}
      onPressOut={event => { press(false); onPressOut?.(event); }}
      style={[style, {
        transform: tilt !== undefined ? [
          { translateY: amount.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) },
          { rotate: amount.interpolate({ inputRange: [0, 1], outputRange: ['0deg', tilt + 'deg'] }) },
          { scale: amount.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] }) },
        ] : [{ scale: amount.interpolate({ inputRange: [0, 1], outputRange: [1, 0.978] }) }],
        opacity: amount.interpolate({ inputRange: [0, 1], outputRange: [1, 0.88] }),
      }]} />
  );
}

export function TabGlyph({ focused, children }: React.PropsWithChildren<{ focused: boolean }>) {
  const reduced = useContext(Reduced);
  const y = useRef(new Animated.Value(focused ? -2 : 0)).current;
  useEffect(() => {
    const toValue = focused ? -2 : 0;
    if (reduced) y.setValue(toValue);
    else Animated.timing(y, { toValue, duration: 170, easing: ease, useNativeDriver: true }).start();
    return () => y.stopAnimation();
  }, [focused, reduced, y]);
  return <Animated.View style={{ transform: [{ translateY: y }] }}>{children}</Animated.View>;
}

// Animate only the new label. Never keep an old balance onscreen in privacy mode.
export function UpdatedValue({ value, hidden, children }: React.PropsWithChildren<{ value: string; hidden: boolean }>) {
  const reduced = useContext(Reduced);
  const previous = useRef(value);
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const changed = previous.current !== value;
    previous.current = value;
    if (reduced || hidden || !changed) opacity.setValue(1);
    else {
      opacity.setValue(0.68);
      Animated.timing(opacity, { toValue: 1, duration: 220, easing: ease, useNativeDriver: true }).start();
    }
    return () => opacity.stopAnimation();
  }, [value, hidden, reduced, opacity]);
  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
}

// Mount only the incoming content so masked balances never crossfade with earlier figures.
export function Reveal({ children }: React.PropsWithChildren) {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) progress.setValue(1);
    else Animated.timing(progress, { toValue: 1, duration: 210, easing: ease, useNativeDriver: true }).start();
    return () => progress.stopAnimation();
  }, [progress, reduced]);
  return (
    <Animated.View style={{
      opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }),
      transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [5, 0] }) }],
    }}>
      {children}
    </Animated.View>
  );
}
