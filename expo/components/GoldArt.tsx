import React, { useEffect, useId, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Stop } from 'react-native-svg';
import { GoldCategory } from '@/types/gold';
import { useReducedMotion } from './Motion';

function Spark({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return <Path transform={`translate(${x} ${y}) scale(${scale})`} d="M0 -9Q1 -1 7 0Q1 1 0 9Q-1 1 -7 0Q-1 -1 0 -9" fill="#FFFCE2" />;
}

export const washes: Record<GoldCategory, string> = {
  jewelry: '#FFE3DC', coin: '#FFECC2', bar: '#DFE8FF', heirloom: '#EFE2FF',
};

export function GoldArt({ kind, size = 72 }: { kind: GoldCategory; size?: number }) {
  const id = 'gold' + useId().replace(/[^a-z0-9]/gi, '');
  const metal = 'url(#' + id + ')';
  const shade = 'url(#' + id + 'shade)';
  return (
    <Svg width={size} height={size} viewBox="0 0 96 96" accessible={false}>
      <Defs>
        <LinearGradient id={id} x1="0%" y1="15%" x2="95%" y2="85%">
          {['#CE6712', '#FFBD29', '#FFF5AD', '#FFCE41', '#E78A0E', '#FFDE63'].map((color, i) =>
            <Stop key={color} offset={i / 5} stopColor={color} />)}
        </LinearGradient>
        <LinearGradient id={id + 'shade'} x1="0%" y1="0%" x2="100%" y2="10%">
          <Stop offset="0" stopColor="#9E400B" /><Stop offset=".35" stopColor="#FFB321" />
          <Stop offset=".65" stopColor="#D57008" /><Stop offset="1" stopColor="#86320D" />
        </LinearGradient>
      </Defs>
      <Ellipse cx="48" cy="82" rx="34" ry="5" fill="#61240C" opacity=".07" />
      <Ellipse cx="48" cy="81" rx="25" ry="3" fill="#61240C" opacity=".12" />
      {kind === 'jewelry' && [0, 1].map(i => (
        <G key={i} transform={i ? 'translate(67 19) rotate(-7) scale(.9)' : 'translate(30 25) rotate(9) scale(.9)'}>
          <Circle cy="1" r="11" fill={shade} /><Circle r="9" fill={metal} />
          <Path d="M0 -7Q12 4 0 7Q-12 4 0 -7" fill="#A71938" stroke="#FFF3A4" strokeWidth="1.4" />
          <Circle cx="-1" cy="-1" r="2" fill="#FF8484" />
          <Circle cy="15" r="5" fill={metal} />
          <Path d="M-19 39Q-16 16 0 16Q16 16 19 39Z" fill={metal} stroke="#B35A0B" />
          <Path d="M-13 37Q-10 20 0 17Q10 20 13 37M-5 37L0 17L5 37" fill="none" stroke="#B35508" strokeWidth="1.2" />
          <Ellipse cy="39" rx="20" ry="5" fill={shade} stroke="#FFF1A2" strokeWidth="2" />
          {[-14,-7,0,7,14].map(x => <Circle key={x} cx={x} cy={49 - Math.abs(x) / 3} r="3.8" fill="#FFFAE7" stroke="#D98625" />)}
          <Spark x={-9} y={26} scale={0.7} />
        </G>
      ))}
      {kind === 'coin' && (
        <G>
          {[74,66,58,50].map(y => (
            <G key={y} transform={`translate(36 ${y})`}>
              <Path d="M-27 -7V0C-27 11 27 11 27 0V-7Z" fill={shade} stroke="#B05811" />
              <Ellipse cy="-7" rx="27" ry="8" fill={metal} stroke="#FFF1A2" />
            </G>
          ))}
          <G transform="rotate(23 59 44)">
            <Ellipse cx="63" cy="45" rx="24" ry="31" fill={shade} />
            <Ellipse cx="58" cy="44" rx="24" ry="31" fill={metal} stroke="#BD5D11" />
            <Ellipse cx="58" cy="44" rx="19" ry="25" stroke="#B35F0E" fill="none" strokeDasharray="2 2" strokeWidth="2" />
            <Path d="M58 26Q60 41 71 44Q60 46 58 62Q56 46 45 44Q56 41 58 26" fill={shade} stroke="#FFF7A8" />
          </G>
          <Spark x={44} y={23} />
        </G>
      )}
      {kind === 'bar' && [[8,36],[40,38],[23,14]].map(([x,y],i) => (
        <G key={i} transform={`translate(${x} ${y})`}>
          <Path d="M0 24L23 0L49 6L52 20L28 44L-2 37Z" fill={shade} stroke="#A9530C" strokeLinejoin="round" />
          <Path d="M0 24L23 0L49 6L26 30Z" fill={metal} stroke="#FFF4A5" strokeLinejoin="round" />
          <Path d="M26 30L28 44L52 20L49 6Z" fill="#9C430A" opacity=".42" />
          <Path d="M12 24L32 3M18 26L39 5" stroke="#FFFAAF" strokeWidth="3" opacity=".5" />
          <Path d="M2 28L22 33" stroke="#FFCA46" strokeWidth="2" />
          {i === 2 && <Spark x={24} y={0} />}
        </G>
      ))}
      {kind === 'heirloom' && (
        <G transform="translate(0 7) rotate(-7 48 48) scale(.96)">
          <Path d="M16 5Q10 46 48 52Q86 46 80 5Q48 -3 16 5" fill="none" stroke={shade} strokeWidth="6" />
          <Path d="M16 5Q10 46 48 52Q86 46 80 5Q48 -3 16 5" fill="none" stroke="#FFF0A1" strokeWidth="3" strokeDasharray="3 2" />
          {[-1,1].map(side => <G key={side} transform={`translate(48 48) scale(${side} 1)`}>
            <Circle cx="23" cy="-9" r="10" fill={metal} stroke="#AB550B" />
            <Circle cx="23" cy="-9" r="5" fill="#FAF3FF" />
            <Circle cx="23" cy="5" r="4" fill="#FDF2D5" stroke="#DD8E32" />
          </G>)}
          <Path d="M48 23C35 35 23 44 27 58Q30 71 48 77Q66 71 69 58C73 44 61 35 48 23" fill={metal} stroke="#9C4A08" strokeWidth="2" />
          <Path d="M48 34Q21 57 48 67Q75 57 48 34" fill="#982241" stroke="#FFF4C5" strokeWidth="3" />
          <Path d="M48 38L39 52L48 58L56 49Z" fill="#ED4559" />
          <Circle cx="48" cy="80" r="6" fill="#FFF6DB" stroke="#D69529" />
          <Spark x={39} y={46} scale={0.75} />
        </G>
      )}
    </Svg>
  );
}

// Five shikharas share a plinth. Scale the outer towers around their bases.
function Shikhara({ x, scale, stone }: { x: number; scale: number; stone: string }) {
  return (
    <G transform={`translate(${x} 47) scale(${scale})`} fill={stone}>
      <Path d="M-16 0L-14 -5H-12Q-10 -23 -5 -32H5Q10 -23 12 -5H14L16 0Z" />
      <Path d="M-7 -30H7M-8 -27H8M-12 -6H12M-14 -3H14M-3 -27L-6 -6M3 -27L6 -6M0 -27V-6" fill="none" />
      <Path d="M-5 -23H5M-6 -19H6M-7 -15H7M-8 -11H8" opacity=".5" />
      <Path d="M-5 -32L-3 -35H3L5 -32ZM0 -35V-46" />
      <Circle cy="-37" r="1.6" fill="#FFDB80" />
      <Path d="M0 -45Q-6 -47 -14 -41Q-7 -43 0 -40Z" fill="#FFCD64" strokeWidth=".7" />
    </G>
  );
}

function Pavilion({ x, stone, night }: { x: number; stone: string; night: boolean }) {
  return (
    <G transform={`translate(${x} 0)`} fill={stone}>
      <Path d="M-27 75V51H-31L-28 47H-23V44H-18V41H-12V38H-6L0 32L6 38H12V41H18V44H23V47H28L31 51H27V75Z" />
      <Path d="M0 32V28M-12 41H12M-18 44H18M-23 47H23M-30 51H30M-27 54H27" />
      {[-21,-7,7,21].map(n => (
        <G key={n} transform={`translate(${n} 54)`}>
          <Path d="M-6 0L-3 4H3L6 0M-4 5H4M-2 5V16H2V5M-4 16H4M-5 18H5" />
        </G>
      ))}
      {night && <Path d="M-3 69V60L0 57L3 60V69Z" stroke="none" fill="#FFDB80" />}
    </G>
  );
}

export function Bazaar({ stone = '#D8481A', night = false }: { stone?: string; night?: boolean }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 88 }}>
      <Svg width="100%" height="100%" viewBox="0 0 400 88" preserveAspectRatio="none" accessible={false}>
        <G stroke="#FFF0CC" strokeWidth="1.05" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity=".78">
          {night ? (
            <G stroke="none">
              <Circle cx="62" cy="17" r="9" fill="#FFF3C8" />
              {[19,37,86,124,268,309,348,382].map((x,i) =>
                <Spark key={x} x={x} y={6 + (i * 7) % 18} scale={0.3 + i % 2 * 0.18} />)}
            </G>
          ) : <Path d="M43 16q4 -2 7 3q2 -6 7 -5M66 8q3 -1 5 2q1 -4 5 -4M316 17q4 -2 7 3q2 -6 7 -5M338 10q4 -1 6 3q2 -5 6 -4" />}
          {[104,157,200,243,296].map((x,i) =>
            <Shikhara key={x} x={x} scale={[.72,.82,.94,.82,.72][i]} stone={stone} />)}
          <Path d="M0 88V52H80V47H320V52H400V88Z" fill={stone} />
          <Path d="M0 55H400M0 58H400M80 50H320M80 53H320" />
          {Array.from({length: 25}, (_,i) => (
            <G key={i} transform={`translate(${i*16} 58)`}>
              <Path d="M-6 0L-2 4H2L6 0M-3 5H3M-1 5V17H1V5M-4 16H4" />
              {night && <Path d="M6 10L8 7L10 10V15H6Z" fill="#FFDE86" stroke="none" />}
            </G>
          ))}
          {[30,130,200,270,370].map(x =>
            <Pavilion key={x} x={x} stone={stone} night={night} />)}
          <Path d="M0 75H400M0 78H400M0 83H400M178 88L188 69H212L222 88Z" fill={stone} />
          <Path d="M186 72H214M185 75H215M183 78H217M182 81H218M180 84H220" />
        </G>
      </Svg>
    </View>
  );
}

// A short flight on refresh, with no idle animation.
export function Kite({ refreshing }: { refreshing: boolean }) {
  const reduced = useReducedMotion();
  const flight = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) flight.setValue(0);
    else if (refreshing) {
      flight.setValue(0);
      Animated.timing(flight, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }).start();
    }
  }, [refreshing, reduced, flight]);
  useEffect(() => () => flight.stopAnimation(), [flight]);
  return (
    <Animated.View pointerEvents="none" style={[styles.kite, { transform: [
      { translateY: flight.interpolate({ inputRange: [0, .45, 1], outputRange: [0, -24, 0] }) },
      { rotate: flight.interpolate({ inputRange: [0, .45, 1], outputRange: ['0deg', '19deg', '0deg'] }) },
    ] }]}>
      <Svg width={42} height={52} viewBox="0 0 42 52" accessible={false}>
        <Path d="M19 28C7 32 17 40 4 46" fill="none" stroke="#FFE8B5" />
        <Path d="M24 1L38 16L19 29L8 11Z" fill="#FFDA52" stroke="#FFF0CE" />
        <Path d="M24 1L19 29L8 11Z" fill="#FFF7D6" />
        <Path d="M8 11Q24 5 38 16M24 1L19 29" fill="none" stroke="#AB4425" strokeWidth=".8" />
        <Path d="M14 30L19 29L20 35Z" fill="#FFDB63" />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({ kite: { position: 'absolute', right: 18, bottom: 70 } });

// Category changes get one small, damped tilt. Static thumbnails have no animation state.
export function ChoiceArt({ kind, selected }: { kind: GoldCategory; selected: boolean }) {
  const reduced = useReducedMotion();
  const phase = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!selected || reduced) {
      phase.setValue(1);
      return;
    }
    phase.setValue(0);
    const motion = Animated.timing(phase, {
      toValue: 1, duration: 360, easing: Easing.out(Easing.quad), useNativeDriver: true,
    });
    motion.start();
    return () => motion.stop();
  }, [selected, reduced, phase]);
  return (
    <Animated.View style={{ transform: [
      { translateY: phase.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, -4, 0] }) },
      { rotate: phase.interpolate({ inputRange: [0, 0.4, 0.8, 1], outputRange: ['0deg', '-6deg', '2deg', '0deg'] }) },
    ] }}>
      <GoldArt kind={kind} size={44} />
    </Animated.View>
  );
}
