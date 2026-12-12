import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { FloridaMap } from '@/components/florida-map';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import type { Spot } from '@/data/spots';
import type { HourForecast } from '@/lib/forecast';

const C = Colors.dark;

/**
 * Today rating card, every activity (user, 2026-12-11): the "right now" details with a faint Florida behind them,
 * the spot marked and gently pulsing, live wind streaks and wave lines at the spot (user, 2026-12-12). No box around it ("so it's not blocky"); the outline is faint enough to keep
 * the text readable over the weather animation.
 */
export function NowPanel({ title, sub, spot, hour, children }: { title: string; sub: string; spot: Spot; hour?: HourForecast; children: ReactNode }) {
  return (
    <View style={styles.wrap}>
      <FloridaMap
        width={300}
        lat={spot.lat}
        lon={spot.lon}
        fill={0.1}
        stroke={0.42}
        pulse
        wind={hour?.wind}
        windDir={hour?.windDir}
        seas={hour?.waveHeight}
        facing={spot.facing}
        style={styles.map}
      />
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
  map: { position: 'absolute', right: -8, top: -30 },
  head: { gap: 1 },
  title: { color: C.accent, letterSpacing: 1.2, fontSize: 12 },
});
