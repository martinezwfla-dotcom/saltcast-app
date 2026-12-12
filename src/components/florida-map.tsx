import { useIsFocused } from 'expo-router';
import { useEffect, useId, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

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
  /** Wind speed (kt) and the direction it blows FROM (deg): a gentle wind-map flow across the whole state. */
  wind?: number | null;
  windDir?: number | null;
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
  // Three clocks at different speeds, so the wind particles never move in lockstep (like the Live wind map).
  const [c1] = useState(() => new Animated.Value(0));
  const [c2] = useState(() => new Animated.Value(0));
  const [c3] = useState(() => new Animated.Value(0));
  const moving = pulse && !still && focused;
  // One trip across a particle's path; stronger wind flows faster.
  const windMs = wind != null ? Math.max(1400, 4200 - wind * 120) : 3200;
  useEffect(() => {
    if (!moving) return;
    const loops = [c1, c2, c3].map((c, i) =>
      Animated.loop(Animated.timing(c, { toValue: 1, duration: windMs * [1, 1.27, 1.61][i], easing: Easing.linear, useNativeDriver: true })),
    );
    loops.forEach((l) => l.start());
    return () => {
      loops.forEach((l) => l.stop());
      [c1, c2, c3].forEach((c) => c.setValue(0.5));
    };
  }, [moving, windMs, c1, c2, c3]);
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
      {wind != null && windDir != null && wind >= 2 ? <WindFlow width={width} height={height} wind={wind} windDir={windDir} clocks={[c1, c2, c3]} color={color} /> : null}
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
 * Live-wind-map style flow (user, 2026-12-12: "moving and look live like in our wind map"): many thin particles
 * with fading trails stream across the whole state the way the wind blows (from windDir toward windDir + 180),
 * each on a long path, at three speeds and staggered starts, so the flow looks continuous. More particles, longer
 * trails and a faster flow as the wind picks up. Native-driver transforms and opacity only.
 */
function WindFlow({
  width,
  height,
  wind,
  windDir,
  clocks,
  color,
}: {
  width: number;
  height: number;
  wind: number;
  windDir: number;
  clocks: Animated.Value[];
  color: string;
}) {
  const id = useGid('flow');
  const n = wind < 6 ? 18 : wind < 12 ? 26 : wind < 18 ? 34 : 42;
  const trail = Math.min(14 + wind * 1.3, 40);
  const path = 150; // px each particle travels before it fades and starts again
  const rot = `${(windDir + 180 - 90 + 360) % 360}deg`;
  const parts = Array.from({ length: n }, (_, i) => {
    // Fixed even scatter (R2 low-discrepancy sequence), so particles spread out, never clump, and don't jump on re-render.
    const fx = (0.5 + i * 0.7548777) % 1;
    const fy = (0.5 + i * 0.5698403) % 1;
    return { x: fx * width, y: fy * height, phase: (i * 0.618034) % 1, clock: clocks[i % clocks.length], len: trail * (0.7 + ((i * 0.37) % 0.6)) };
  });
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      {parts.map((pt, i) => {
        const p = Animated.modulo(Animated.add(pt.clock, pt.phase), 1);
        return (
          <View
            key={i}
            style={{ position: 'absolute', left: pt.x - path / 2, top: pt.y - 3, width: path, height: 6, transform: [{ rotate: rot }] }}
          >
            <Animated.View
              style={{
                width: pt.len,
                opacity: p.interpolate({ inputRange: [0, 0.15, 0.8, 1], outputRange: [0, 1, 1, 0] }),
                transform: [{ translateX: p.interpolate({ inputRange: [0, 1], outputRange: [0, path - pt.len] }) }],
              }}
            >
              <Svg width={pt.len} height={6}>
                <Defs>
                  {/* userSpaceOnUse: a flat line has a zero-height box, so a bounding-box gradient would paint nothing. */}
                  <LinearGradient id={`${id}${i}`} gradientUnits="userSpaceOnUse" x1={0} y1={3} x2={pt.len} y2={3}>
                    <Stop offset="0" stopColor={color} stopOpacity={0} />
                    <Stop offset="1" stopColor={color} stopOpacity={0.75} />
                  </LinearGradient>
                </Defs>
                <Path d={`M1 3H${pt.len - 1.5}`} stroke={`url(#${id}${i})`} strokeWidth={1.7} strokeLinecap="round" />
              </Svg>
            </Animated.View>
          </View>
        );
      })}
    </View>
  );
}

/** A gradient id unique to this drawing (several Svgs can share a page on the web preview). */
function useGid(name: string) {
  return name + useId().replace(/[^a-zA-Z0-9]/g, '');
}
