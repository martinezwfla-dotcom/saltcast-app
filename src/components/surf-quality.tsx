import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui';
import { Colors } from '@/constants/theme';
import type { Spot } from '@/data/spots';
import type { HourForecast, TideEvent } from '@/lib/forecast';
import { PlanName } from '@/lib/pro';
import { surfQuality } from '@/lib/verdict';

const C = Colors.dark;

/** "Tide coming in" / "Tide going out" from the next high or low tide after `at`. */
function tideWord(tides: TideEvent[] | undefined, at: number) {
  const next = tides?.find((t) => t.time > at);
  if (!next) return '';
  return next.type === 'high' ? ' Tide coming in.' : ' Tide going out.';
}

/**
 * Today tab, Surfing: a short line on how good the waves are right now (user, 2026-12-09), e.g.
 * "Waves 2-3 ft · Fair: weak wind swell at 6 s, cross wind from the N, a bit bumpy. Tide coming in." (user: lead with the wave height range).
 * A Saltcast Local feature: free users see a locked teaser that opens the plan page, like the Score pill.
 */
export function SurfQualityLine({
  hour,
  spot,
  tides,
  unlocked,
  onLocked,
}: {
  hour: HourForecast;
  spot: Spot;
  tides?: TideEvent[];
  unlocked: boolean;
  onLocked: () => void;
}) {
  const q = surfQuality(hour, spot);
  if (!q) return null;
  if (!unlocked)
    return (
      <Pressable onPress={onLocked} style={styles.row} accessibilityRole="button" accessibilityLabel={`Wave quality with ${PlanName}`}>
        <Icon name="lock.fill" size={14} color={C.maybe} />
        <ThemedText type="small" themeColor="textSecondary" style={styles.text}>
          Wave quality: how clean and powerful the surf is, with {PlanName}
        </ThemedText>
      </Pressable>
    );
  return (
    <View style={styles.row} accessibilityLabel={`Wave quality. ${q.blurb}`}>
      <Icon name="water.waves" size={16} />
      <ThemedText type="small" style={styles.text}>
        <ThemedText type="smallBold">{q.blurb.split(' · ')[0]}</ThemedText>
        {` · ${q.blurb.split(' · ').slice(1).join(' · ')}`}
        {tideWord(tides, hour.time)}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  text: { flexShrink: 1 },
});
