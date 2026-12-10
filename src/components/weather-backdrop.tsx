/**
 * Live weather backdrop behind the spot name and rating on Today, matching the website (wxfx.js):
 * sun glow and slowly turning rays, stars and a moon at night, drifting clouds, fog banks, rain slanted
 * by the wind, dim lightning flashes in storms, and wind streaks from 12 kt up.
 *
 * Built only from React Native's Animated (native driver, transforms and opacity) and react-native-svg,
 * so it adds no native modules and stays light on battery. It stops when the Today tab is not showing,
 * and draws a still picture when the phone's Reduce Motion setting is on.
 */
import { useIsFocused } from 'expo-router';
import { useEffect, useId, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, LayoutChangeEvent, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { effectiveCloud, HourForecast, isWetHour } from '@/lib/forecast';

export type WxKind = 'clear' | 'mostly' | 'part' | 'mostlycloudy' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'heavy' | 'storm';

/** The sky right now, in the same steps as the website. */
export function wxKind(h: HourForecast): WxKind | null {
  const code = h.weatherCode;
  if ((code != null && code >= 95) || h.obs?.storm) return 'storm';
  if ((code != null && code >= 45 && code <= 48) || h.obs?.fog) return 'fog';
  if (isWetHour(h)) return code === 65 || code === 82 ? 'heavy' : code != null && code <= 57 ? 'drizzle' : 'rain';
  const cc = effectiveCloud(h);
  if (cc == null) return null;
  return cc < 15 ? 'clear' : cc < 35 ? 'mostly' : cc < 65 ? 'part' : cc < 85 ? 'mostlycloudy' : 'cloudy';
}

const CLOUDS: Record<WxKind, number> = { clear: 0, mostly: 2, part: 3, mostlycloudy: 5, cloudy: 6, fog: 2, drizzle: 5, rain: 6, heavy: 6, storm: 6 };
const RAIN: Partial<Record<WxKind, number>> = { drizzle: 14, rain: 26, heavy: 40, storm: 40 };

// Fixed pseudo-random numbers, so the picture doesn't jump around when the screen re-renders.
/** A gradient id unique to this drawing (several Svgs share one page on the web preview). */
function useGid(name: string) {
  return name + useId().replace(/[^a-zA-Z0-9]/g, '');
}

function seeded(n: number) {
  let s = n * 9301 + 49297;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function useLoop(on: boolean, duration: number, delay = 0, easing = Easing.linear) {
  const v = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    if (!on) {
      v.setValue(0.5);
      return;
    }
    v.setValue(0);
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration, delay, easing, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [on, duration, delay, easing, v]);
  return v;
}

export function WeatherBackdrop({ hour, height = 220 }: { hour: HourForecast; height?: number }) {
  const gFade = useGid('gFade');
  const kind = wxKind(hour);
  const focused = useIsFocused();
  const [still, setStill] = useState(false);
  const [w, setW] = useState(0);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => sub.remove();
  }, []);
  const onLayout = (e: LayoutChangeEvent) => setW(Math.round(e.nativeEvent.layout.width));
  const run = focused && !still;
  const night = !hour.isDay;
  const wind = hour.wind ?? 0;
  // Wind blows toward (from + 180); on screen east is right. Never fully still.
  const dir = hour.windDir == null ? 1 : -Math.sin((hour.windDir * Math.PI) / 180) >= 0 ? 1 : -1;
  const H = height;

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { height: H, bottom: undefined }]} onLayout={onLayout}>
      {kind && w > 0 ? (
        <>
          <Sky kind={kind} night={night} w={w} h={H} />
          {night && (kind === 'clear' || kind === 'mostly' || kind === 'part') ? <Stars w={w} h={H} run={run} /> : null}
          {!night && (kind === 'clear' || kind === 'mostly' || kind === 'part' || kind === 'mostlycloudy') ? (
            <Sun x={w - 64} strength={kind === 'clear' ? 1 : kind === 'mostly' ? 0.85 : kind === 'part' ? 0.65 : 0.35} run={run} />
          ) : null}
          {night && kind !== 'storm' && kind !== 'heavy' && kind !== 'fog' ? <Moon x={w - 64} /> : null}
          {Array.from({ length: CLOUDS[kind] }, (_, i) => (
            <Cloud key={`c${i}`} i={i} w={w} h={H} dir={dir} wind={wind} dark={kind === 'storm' || kind === 'heavy'} run={run} />
          ))}
          {kind === 'fog' ? [0, 1, 2, 3].map((i) => <FogBank key={`f${i}`} i={i} w={w} h={H} dir={dir} run={run} />) : null}
          {RAIN[kind] ? <Rain count={RAIN[kind]!} w={w} h={H} slant={dir * Math.min(0.5, 0.08 + wind / 45)} light={kind === 'drizzle'} run={run} /> : null}
          {wind >= 12
            ? Array.from({ length: Math.min(7, Math.round((wind - 8) / 2.5)) }, (_, i) => (
                <Streak key={`s${i}`} i={i} w={w} h={H} dir={dir} wind={wind} run={run} />
              ))
            : null}
          {kind === 'storm' ? <Lightning w={w} h={H} run={run} /> : null}
          {/* Fade into the card below the rating. */}
          <Svg width={w} height={H} style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id={gFade} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0.55" stopColor="#153B47" stopOpacity="0" />
                <Stop offset="1" stopColor="#153B47" stopOpacity="1" />
              </LinearGradient>
            </Defs>
            <Rect width={w} height={H} fill={`url(#${gFade})`} />
          </Svg>
        </>
      ) : null}
    </View>
  );
}

function Sky({ kind, night, w, h }: { kind: WxKind; night: boolean; w: number; h: number }) {
  const gSky = useGid('gSky');
  const [c, a] =
    kind === 'storm'
      ? ['#28324A', 0.6]
      : kind === 'heavy' || kind === 'rain' || kind === 'drizzle'
        ? ['#32465A', 0.5]
        : kind === 'fog'
          ? ['#96A5AF', 0.25]
          : kind === 'cloudy' || kind === 'mostlycloudy'
            ? ['#505F6E', 0.4]
            : night
              ? ['#141E46', 0.6]
              : ['#2878AA', 0.35];
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={gSky} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={c} stopOpacity={a} />
          <Stop offset="1" stopColor={c} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      <Rect width={w} height={h} fill={`url(#${gSky})`} />
    </Svg>
  );
}

function Sun({ x, strength, run }: { x: number; strength: number; run: boolean }) {
  const gGlow = useGid('gGlow');
  const R = 130;
  const spin = useLoop(run, 120000);
  const pulse = useLoop(run, 5000, 0, Easing.inOut(Easing.sin));
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const scale = pulse.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.06, 1] });
  const rays = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6;
    const l = R * (i % 2 ? 0.75 : 1);
    const p = (r: number, d: number) => `${R + Math.cos(a + d) * r},${R + Math.sin(a + d) * r}`;
    return `M${p(0, 0)} L${p(l, -0.016)} L${p(l, 0.016)} Z`;
  });
  return (
    <View style={{ position: 'absolute', left: x - R, top: -6 - R, width: R * 2, height: R * 2 }}>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale }] }]}>
        <Svg width={R * 2} height={R * 2}>
          <Defs>
            <RadialGradient id={gGlow} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor="#FFD65A" stopOpacity={0.55 * strength} />
              <Stop offset="0.25" stopColor="#FFC846" stopOpacity={0.22 * strength} />
              <Stop offset="1" stopColor="#FFC846" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx={R} cy={R} r={R} fill={`url(#${gGlow})`} />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate }] }]}>
        <Svg width={R * 2} height={R * 2}>
          <G>
            {rays.map((d, i) => (
              <Path key={i} d={d} fill="#FFCD50" fillOpacity={0.11 * strength} />
            ))}
          </G>
        </Svg>
      </Animated.View>
      <Svg width={R * 2} height={R * 2} style={StyleSheet.absoluteFill}>
        <Circle cx={R} cy={R} r={16} fill="#FFCE46" opacity={0.85 * strength} />
      </Svg>
    </View>
  );
}

function Moon({ x }: { x: number }) {
  const gMoon = useGid('gMoon');
  return (
    <Svg width={140} height={140} style={{ position: 'absolute', left: x - 70, top: 6 - 70 }}>
      <Defs>
        <RadialGradient id={gMoon} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#E6ECFF" stopOpacity="0.3" />
          <Stop offset="1" stopColor="#E6ECFF" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Circle cx={70} cy={70} r={70} fill={`url(#${gMoon})`} />
      {/* Crescent: a full disc with a bite taken out. */}
      <Path d="M 70 61 A 9 9 0 1 0 78.6 72.8 A 7.6 7.6 0 1 1 70 61 Z" fill="#F0F2FF" opacity={0.9} />
    </Svg>
  );
}

function Stars({ w, h, run }: { w: number; h: number; run: boolean }) {
  const stars = useMemo(() => {
    const r = seeded(7);
    return Array.from({ length: 16 }, () => ({ x: r() * w, y: r() * h * 0.7, s: 1 + r() * 2, d: 1800 + r() * 2600, o: r() * 2000 }));
  }, [w, h]);
  return (
    <>
      {stars.map((s, i) => (
        <Star key={i} {...s} run={run} />
      ))}
    </>
  );
}

function Star({ x, y, s, d, o, run }: { x: number; y: number; s: number; d: number; o: number; run: boolean }) {
  const t = useLoop(run, d, o, Easing.inOut(Easing.sin));
  const opacity = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.25, 0.8, 0.25] });
  return <Animated.View style={{ position: 'absolute', left: x, top: y, width: s, height: s, borderRadius: s, backgroundColor: '#FFFFFF', opacity }} />;
}

function Cloud({ i, w, h, dir, wind, dark, run }: { i: number; w: number; h: number; dir: number; wind: number; dark: boolean; run: boolean }) {
  const gPuff = useGid('gPuff');
  const shape = useMemo(() => {
    const r = seeded(i + 3);
    const R = 45 + r() * 40;
    return {
      R,
      y: (r() * 0.6 - 0.1) * h,
      a: dark ? 0.16 + r() * 0.1 : 0.1 + r() * 0.1,
      start: r(),
      speed: 0.6 + r() * 0.8,
      // Puffs around the middle of a box big enough that no puff is cut off at the edge.
      puffs: Array.from({ length: 5 }, () => [R * 2.2 + (r() * 2.2 - 1.1) * R, R * 1.2 + (r() * 0.6 - 0.3) * R, (0.45 + r() * 0.35) * R]),
    };
  }, [i, h, dark]);
  // The box runs from fully off the left edge to fully off the right edge, then starts over.
  const span = w + shape.R * 5.4;
  const px = Math.max(4, wind * 2.2) * shape.speed * 0.35; // px per second, like the website
  const t = useLoop(run, (span / px) * 1000);
  const tx = t.interpolate({ inputRange: [0, 1], outputRange: [0, span] });
  const translateX = Animated.modulo(Animated.add(tx, shape.start * span), span).interpolate({
    inputRange: [0, span],
    outputRange: dir > 0 ? [-shape.R * 4.4, w + shape.R] : [w + shape.R, -shape.R * 4.4],
  });
  const color = dark ? '#96A0AF' : '#CDD7E1';
  const cw = shape.R * 4.4;
  const ch = shape.R * 2.4;
  return (
    <Animated.View style={{ position: 'absolute', left: -shape.R, top: shape.y - ch / 2, transform: [{ translateX }] }}>
      <Svg width={cw} height={ch}>
        <Defs>
          <RadialGradient id={gPuff} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={shape.a} />
            <Stop offset="1" stopColor={color} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        {shape.puffs.map((p, k) => (
          <Circle key={k} cx={p[0]} cy={p[1]} r={p[2]} fill={`url(#${gPuff})`} />
        ))}
      </Svg>
    </Animated.View>
  );
}

function FogBank({ i, w, h, dir, run }: { i: number; w: number; h: number; dir: number; run: boolean }) {
  const gFog = useGid('gFog');
  const r = seeded(i + 11);
  const bw = w * (0.7 + r() * 0.5);
  const bh = 40 + r() * 40;
  const y = (0.1 + r() * 0.75) * h;
  const t = useLoop(run, 40000 + r() * 30000, 0, Easing.inOut(Easing.sin));
  const translateX = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, dir * w * 0.35, 0] });
  return (
    <Animated.View style={{ position: 'absolute', left: (r() - 0.5) * w * 0.6, top: y - bh / 2, transform: [{ translateX }] }}>
      <Svg width={bw} height={bh}>
        <Defs>
          <RadialGradient id={gFog} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#C8D4DC" stopOpacity={0.3 + r() * 0.15} />
            <Stop offset="1" stopColor="#C8D4DC" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Ellipse cx={bw / 2} cy={bh / 2} rx={bw / 2} ry={bh / 2} fill={`url(#${gFog})`} />
      </Svg>
    </Animated.View>
  );
}

/**
 * Rain: two sheets of drops, each twice the card's height with the same drops in both halves, sliding down
 * one half per loop so it never jumps. The whole sheet is tilted for the wind.
 */
function Rain({ count, w, h, slant, light, run }: { count: number; w: number; h: number; slant: number; light: boolean; run: boolean }) {
  const deg = `${(-Math.atan(slant) * 180) / Math.PI}deg`;
  return (
    <View style={[StyleSheet.absoluteFill, { transform: [{ rotate: deg }, { scale: 1.3 }] }]}>
      <RainSheet seed={1} count={Math.round(count * 0.6)} w={w} h={h} speed={light ? 1500 : 900} len={light ? 8 : 14} alpha={light ? 0.3 : 0.45} run={run} />
      <RainSheet seed={2} count={Math.round(count * 0.4)} w={w} h={h} speed={light ? 2100 : 1300} len={light ? 6 : 10} alpha={light ? 0.2 : 0.3} run={run} />
    </View>
  );
}

function RainSheet({ seed, count, w, h, speed, len, alpha, run }: { seed: number; count: number; w: number; h: number; speed: number; len: number; alpha: number; run: boolean }) {
  const drops = useMemo(() => {
    const r = seeded(seed);
    return Array.from({ length: count }, () => ({ x: r() * w, y: r() * h }));
  }, [seed, count, w, h]);
  const t = useLoop(run, speed);
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [-h, 0] });
  const drop = (d: { x: number; y: number }, k: string) => (
    <View key={k} style={{ position: 'absolute', left: d.x, top: d.y, width: 1.4, height: len, borderRadius: 1, backgroundColor: '#DCECF2', opacity: alpha }} />
  );
  return (
    <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: w, height: h * 2, transform: [{ translateY }] }}>
      {drops.map((d, k) => drop(d, `a${k}`))}
      {drops.map((d, k) => drop({ x: d.x, y: d.y + h }, `b${k}`))}
    </Animated.View>
  );
}

function Streak({ i, w, h, dir, wind, run }: { i: number; w: number; h: number; dir: number; wind: number; run: boolean }) {
  const gSt = useGid('gSt');
  const r = seeded(i + 21);
  const L = 60 + r() * 70;
  const y = (0.08 + r() * 0.8) * h;
  const span = w + L * 2;
  const t = useLoop(run, (span / (wind * 14 + 80 + r() * 80)) * 1000, r() * 1500);
  const translateX = t.interpolate({ inputRange: [0, 1], outputRange: dir > 0 ? [-L, w + L] : [w + L, -L] });
  let d = '';
  for (let n = 0; n <= 10; n++) d += `${n ? 'L' : 'M'}${(L * n) / 10},${6 + Math.sin(n * 0.6 + i) * 3} `;
  return (
    <Animated.View style={{ position: 'absolute', left: -L / 2, top: y, transform: [{ translateX }, { scaleX: dir }] }}>
      <Svg width={L} height={12}>
        <Defs>
          <LinearGradient id={gSt} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#DCECF2" stopOpacity="0" />
            <Stop offset="1" stopColor="#DCECF2" stopOpacity={0.3 + r() * 0.2} />
          </LinearGradient>
        </Defs>
        <Path d={d} stroke={`url(#${gSt})`} strokeWidth={1.4} strokeLinecap="round" fill="none" />
      </Svg>
    </Animated.View>
  );
}

/** A soft double flash every few seconds, kept dim on purpose. */
function Lightning({ w, h, run }: { w: number; h: number; run: boolean }) {
  const o = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    if (!run) return;
    const flash = (wait: number) =>
      Animated.sequence([
        Animated.delay(wait),
        Animated.timing(o, { toValue: 0.22, duration: 60, useNativeDriver: true }),
        Animated.timing(o, { toValue: 0.04, duration: 90, useNativeDriver: true }),
        Animated.timing(o, { toValue: 0.16, duration: 60, useNativeDriver: true }),
        Animated.timing(o, { toValue: 0, duration: 450, useNativeDriver: true }),
      ]);
    const a = Animated.loop(Animated.sequence([flash(3500), flash(6500), flash(4800)]));
    a.start();
    return () => {
      a.stop();
      o.setValue(0);
    };
  }, [run, o]);
  return <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, backgroundColor: '#DCE6FF', opacity: o }} />;
}
