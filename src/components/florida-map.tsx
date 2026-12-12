import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

/**
 * A faint outline of Florida with the spot marked, drawn behind the "right now" panel on the Today rating card
 * (user, 2026-12-11: "the state of Florida in the background"). Simplified coastline (about 80 points), drawn on
 * the phone, no data needed. With pulse (user, 2026-12-11/12), the state slowly pulses lighter and darker and a ring
 * ripples out from the spot: native-driver opacity/scale only, paused off the Today tab and still with Reduce Motion.
 */

// [lon, lat], clockwise from the Alabama line at the Gulf.
const MAIN: [number, number][] = [
  [-87.52, 30.28], [-87.6, 30.6], [-87.63, 31.0], [-86.4, 31.0], [-85.0, 31.0], [-85.0, 30.75], [-84.86, 30.71],
  [-83.5, 30.64], [-82.22, 30.57], [-82.05, 30.68], [-82.02, 30.79], [-81.45, 30.71], [-81.43, 30.5], [-81.39, 30.25],
  [-81.3, 29.95], [-81.2, 29.7], [-81.07, 29.4], [-80.93, 29.1], [-80.74, 28.8], [-80.58, 28.6], [-80.54, 28.45],
  [-80.6, 28.25], [-80.5, 27.95], [-80.36, 27.6], [-80.22, 27.25], [-80.08, 26.95], [-80.03, 26.6], [-80.08, 26.15],
  [-80.12, 25.8], [-80.25, 25.5], [-80.38, 25.25], [-80.6, 25.15], [-80.9, 25.14], [-81.1, 25.3], [-81.2, 25.6],
  [-81.35, 25.82], [-81.7, 25.95], [-81.8, 26.15], [-81.88, 26.45], [-82.05, 26.55], [-82.18, 26.75], [-82.3, 26.95],
  [-82.45, 27.15], [-82.6, 27.4], [-82.72, 27.65], [-82.82, 27.85], [-82.83, 28.05], [-82.78, 28.3], [-82.7, 28.6],
  [-82.68, 28.85], [-82.82, 29.05], [-83.05, 29.15], [-83.25, 29.4], [-83.45, 29.65], [-83.65, 29.92], [-83.95, 30.06],
  [-84.25, 30.08], [-84.38, 29.96], [-84.6, 29.86], [-84.9, 29.72], [-85.15, 29.68], [-85.35, 29.68], [-85.38, 29.85],
  [-85.55, 30.0], [-85.8, 30.15], [-86.1, 30.3], [-86.5, 30.39], [-86.85, 30.38], [-87.2, 30.33],
];
// The Keys, a thin arc from Key Largo to Key West.
const KEYS: [number, number][] = [
  [-80.42, 25.22], [-80.55, 25.0], [-80.75, 24.86], [-81.05, 24.71], [-81.4, 24.64], [-81.6, 24.58], [-81.8, 24.55],
];

const West = -87.7;
const East = -79.5;
const North = 31.05;
const South = 24.45;
const K = Math.cos((27.8 * Math.PI) / 180); // shrink longitude at Florida's latitude so the shape isn't stretched
const W = (East - West) * K;
const H = North - South;
/** Height over width of the drawn state, to size the map so all of it fits a box. */
export const FloridaAspect = H / W;

const x = (lon: number, s: number) => (lon - West) * K * s;
const y = (lat: number, s: number) => (North - lat) * s;
const path = (pts: [number, number][], s: number, close: boolean) =>
  pts.map(([lo, la], i) => `${i ? 'L' : 'M'}${x(lo, s).toFixed(1)} ${y(la, s).toFixed(1)}`).join('') + (close ? 'Z' : '');

export function FloridaMap({
  width,
  lat,
  lon,
  color = '#9FD8DC',
  dot = '#3FC1C9',
  glow = '#BFF4F2',
  fill = 0.07,
  stroke = 0.28,
  pulse = false,
  style,
}: {
  width: number;
  lat?: number;
  lon?: number;
  color?: string;
  dot?: string;
  /** Color of the candle-glow halo around the state. */
  glow?: string;
  fill?: number;
  stroke?: number;
  pulse?: boolean;
  style?: ViewStyle;
}) {
  const focused = useIsFocused();
  const [still, setStill] = useState(false);
  const [breathe] = useState(() => new Animated.Value(0));
  const [ring] = useState(() => new Animated.Value(0));
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!pulse || still || !focused) return;
    // Candle glow (user, 2026-12-12): the state's halo flickers softly at uneven steps, never fully out.
    const step = (to: number, ms: number) => Animated.timing(breathe, { toValue: to, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const slow = Animated.loop(
      Animated.sequence([step(1, 700), step(0.7, 380), step(0.95, 520), step(0.45, 900), step(0.85, 450), step(0.6, 350), step(1, 800), step(0.35, 1100), step(0.75, 600)]),
    );
    const ripple = Animated.loop(
      Animated.sequence([
        Animated.timing(ring, { toValue: 1, duration: 2400, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.delay(600),
      ]),
    );
    slow.start();
    ripple.start();
    return () => {
      slow.stop();
      ripple.stop();
      breathe.setValue(0);
      ring.setValue(0);
    };
  }, [pulse, still, focused, breathe, ring]);
  const s = width / W;
  const height = H * s;
  const here = lat != null && lon != null ? { cx: x(lon, s), cy: y(lat, s) } : null;
  const main = path(MAIN, s, true);
  const keys = path(KEYS, s, false);
  return (
    <View pointerEvents="none" style={style} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {/* The glow: the outline drawn wide and soft three times, flickering like a candle behind the crisp state. */}
      <Animated.View style={{ position: 'absolute', left: 0, top: 0, opacity: pulse ? breathe.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }) : 0.6 }}>
        <Svg width={width} height={height}>
          <Path d={main} fill={glow} fillOpacity={0.1} stroke={glow} strokeOpacity={0.07} strokeWidth={18} strokeLinejoin="round" />
          <Path d={main} fill="none" stroke={glow} strokeOpacity={0.12} strokeWidth={10} strokeLinejoin="round" />
          <Path d={main} fill="none" stroke={glow} strokeOpacity={0.3} strokeWidth={4} strokeLinejoin="round" />
          <Path d={keys} fill="none" stroke={glow} strokeOpacity={0.25} strokeWidth={6} strokeLinecap="round" />
        </Svg>
      </Animated.View>
      <Svg width={width} height={height}>
        <Path d={main} fill={color} fillOpacity={fill} stroke={color} strokeOpacity={stroke} strokeWidth={1.2} strokeLinejoin="round" />
        <Path d={keys} fill="none" stroke={color} strokeOpacity={stroke} strokeWidth={1.6} strokeLinecap="round" />
        {here ? <Circle cx={here.cx} cy={here.cy} r={4.5} fill={dot} stroke="#0B2530" strokeWidth={1.5} /> : null}
      </Svg>
      {pulse && here ? (
        <Animated.View
          style={{
            position: 'absolute',
            left: here.cx - 14,
            top: here.cy - 14,
            width: 28,
            height: 28,
            borderRadius: 14,
            borderWidth: 2,
            borderColor: dot,
            opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
            transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.4, 2.4] }) }],
          }}
        />
      ) : null}
      {pulse && here ? (
        <Animated.View
          style={{
            position: 'absolute',
            left: here.cx - 9,
            top: here.cy - 9,
            width: 18,
            height: 18,
            borderRadius: 9,
            backgroundColor: dot,
            opacity: ring.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.45, 0.15, 0.45] }),
            transform: [{ scale: ring.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.5, 1] }) }],
          }}
        />
      ) : null}
    </View>
  );
}
