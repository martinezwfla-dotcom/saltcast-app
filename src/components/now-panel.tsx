import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { FloridaAspect, FloridaMap } from '@/components/florida-map';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import type { Spot } from '@/data/spots';

const C = Colors.dark;

/**
 * Today rating card, every activity (user, 2026-12-11): the "right now" details with a faint Florida behind them,
 * the spot marked and gently pulsing. Wind streaks were tried and dropped: they read as rain (user, 2026-12-12). No box around it ("so it's not blocky"); the outline is faint enough to keep
 * the text readable over the weather animation.
 */
export function NowPanel({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <ThemedText type="smallBold" style={styles.title}>
          {title.toUpperCase()}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {sub}
        </ThemedText>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', gap: 10 },
  head: { gap: 1 },
  title: { color: C.accent, letterSpacing: 1.2, fontSize: 12 },
});

/**
 * The glowing Florida behind the whole rating card, sized from the card's measured size so the entire state, Keys
 * included, always fits (user, 2026-12-12: the bottom was cut off when the card was short). Up to 360 px wide,
 * anchored to the right, centered top to bottom.
 */
export function CardFlorida({ spot, width, height }: { spot: Spot; width: number; height: number }) {
  if (width <= 0 || height <= 0) return null;
  const pad = 10; // room for the glow halo inside the card's rounded edge
  const w = Math.max(0, Math.min(360, width * 0.9, (height - pad * 2) / FloridaAspect));
  const h = w * FloridaAspect;
  return (
    <FloridaMap
      width={w}
      lat={spot.town?.lat ?? spot.lat}
      lon={spot.town?.lon ?? spot.lon}
      fill={0.16}
      stroke={0.6}
      pulse
      style={{ position: 'absolute', right: pad, top: Math.max(pad, (height - h) / 2) }}
    />
  );
}
