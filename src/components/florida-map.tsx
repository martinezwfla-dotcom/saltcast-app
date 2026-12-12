import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

/**
 * A faint outline of Florida with the spot marked, drawn behind the "right now" panel on the Today rating card
 * (user, 2026-12-11: "the state of Florida in the background"). Simplified coastline (about 80 points), drawn on
 * the phone, no data needed. With pulse (user, 2026-12-11: "maybe it's pulsing"), the state slowly breathes and a ring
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
  fill = 0.07,
  stroke = 0.28,
  pulse = false,
  wind,
  windDir,
  seas,
  facing,
  style,
}: {
  width: number;
  lat?: number;
  lon?: number;
  color?: string;
  dot?: string;
  fill?: number;
  stroke?: number;
  pulse?: boolean;
  /** Wind speed (kt) and the direction it blows FROM (deg): animated streaks blowing across the spot. */
  wind?: number | null;
  windDir?: number | null;
  /** Seas (ft) and the way the beach faces (deg): wave lines rolling in from open water. */
  seas?: number | null;
  facing?: number;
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
    const slow = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, { toValue: 1, duration: 3200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(breathe, { toValue: 0, duration: 3200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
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
  const [drift] = useState(() => new Animated.Value(0));
  const [roll] = useState(() => new Animated.Value(0));
  const moving = pulse && !still && focused;
  // Stronger wind blows faster; bigger seas roll a little slower.
  const windMs = wind != null ? Math.max(900, 2600 - wind * 70) : 2000;
  useEffect(() => {
    if (!moving) return;
    const a = Animated.loop(Animated.timing(drift, { toValue: 1, duration: windMs, easing: Easing.linear, useNativeDriver: true }));
    const b = Animated.loop(Animated.timing(roll, { toValue: 1, duration: 2800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }));
    a.start();
    b.start();
    return () => {
      a.stop();
      b.stop();
      drift.setValue(0.5);
      roll.setValue(0.5);
    };
  }, [moving, windMs, drift, roll]);
  const s = width / W;
  const height = H * s;
  const here = lat != null && lon != null ? { cx: x(lon, s), cy: y(lat, s) } : null;
  return (
    <View pointerEvents="none" style={style} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Animated.View style={pulse ? { opacity: breathe.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) } : null}>
      <Svg width={width} height={height}>
        <Path d={path(MAIN, s, true)} fill={color} fillOpacity={fill} stroke={color} strokeOpacity={stroke} strokeWidth={1.2} strokeLinejoin="round" />
        <Path d={path(KEYS, s, false)} fill="none" stroke={color} strokeOpacity={stroke} strokeWidth={1.6} strokeLinecap="round" />
        {here ? (
          <>
            <Circle cx={here.cx} cy={here.cy} r={9} fill={dot} fillOpacity={0.18} />
            <Circle cx={here.cx} cy={here.cy} r={4} fill={dot} stroke="#0B2530" strokeWidth={1.5} />
          </>
        ) : null}
      </Svg>
      </Animated.View>
      {here && wind != null && windDir != null && wind >= 3 ? <WindStreaks cx={here.cx} cy={here.cy} wind={wind} windDir={windDir} t={drift} color={color} /> : null}
      {here && seas != null && facing != null ? <WaveLines cx={here.cx} cy={here.cy} seas={seas} facing={facing} t={roll} color={color} /> : null}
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
            opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }),
            transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.4, 2.2] }) }],
          }}
        />
      ) : null}
    </View>
  );
}

/**
 * Wind streaks across the spot, pointing the way the wind blows (from windDir toward windDir + 180). More and
 * longer streaks as the wind picks up. t runs 0 to 1 over and over: the streaks slide downwind and fade.
 */
function WindStreaks({ cx, cy, wind, windDir, t, color }: { cx: number; cy: number; wind: number; windDir: number; t: Animated.Value; color: string }) {
  const n = wind < 8 ? 2 : wind < 15 ? 3 : 4;
  const len = Math.min(16 + wind * 1.4, 44);
  const box = 120;
  // Screen angle: a bearing of 90° (east) is +x, so rotate by bearing - 90.
  const rot = `${(windDir + 180 - 90 + 360) % 360}deg`;
  const lines = Array.from({ length: n }, (_, i) => ({ y: box / 2 - 18 + (i * 36) / Math.max(n - 1, 1), x: 18 + ((i * 23) % 30) }));
  return (
    <View style={{ position: 'absolute', left: cx - box / 2, top: cy - box / 2, width: box, height: box, transform: [{ rotate: rot }] }}>
      <Animated.View
        style={{
          opacity: t.interpolate({ inputRange: [0, 0.2, 0.75, 1], outputRange: [0.3, 0.95, 0.95, 0.3] }),
          transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [-22, 22] }) }],
        }}
      >
        <Svg width={box} height={box}>
          {lines.map((l, i) => (
            <Path
              key={i}
              d={`M${l.x} ${l.y}h${len}m-7 -4l7 4l-7 4`}
              stroke={color}
              strokeOpacity={0.85}
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ))}
        </Svg>
      </Animated.View>
    </View>
  );
}

/**
 * Wave lines off the beach, out toward open water (the way the beach faces), rolling in toward the spot.
 * One line under 1 ft, two under 2.5 ft, three above; taller swells for bigger seas.
 */
function WaveLines({ cx, cy, seas, facing, t, color }: { cx: number; cy: number; seas: number; facing: number; t: Animated.Value; color: string }) {
  const n = seas < 1 ? 1 : seas < 2.5 ? 2 : 3;
  const amp = Math.min(1.5 + seas * 0.9, 5);
  const w = 56;
  const box = 70;
  const out = 30; // px from the spot toward open water
  const r = (facing * Math.PI) / 180;
  const ox = cx + Math.sin(r) * out;
  const oy = cy - Math.cos(r) * out;
  const wave = (y: number) => {
    let d = `M${(box - w) / 2} ${y}`;
    for (let i = 0; i < 4; i++) d += `q${w / 8} ${i % 2 ? amp : -amp} ${w / 4} 0`;
    return d;
  };
  return (
    <View style={{ position: 'absolute', left: ox - box / 2, top: oy - box / 2, width: box, height: box, transform: [{ rotate: `${facing}deg` }] }}>
      <Animated.View
        style={{
          opacity: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.55, 1, 0.55] }),
          // In this box "down" points back at the beach, so the lines roll in toward the spot.
          transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [-5, 5] }) }],
        }}
      >
        <Svg width={box} height={box}>
          {Array.from({ length: n }, (_, i) => (
            <Path key={i} d={wave(box / 2 - 12 + i * 11)} stroke={color} strokeOpacity={0.8 - i * 0.18} strokeWidth={1.8} strokeLinecap="round" fill="none" />
          ))}
        </Svg>
      </Animated.View>
    </View>
  );
}
