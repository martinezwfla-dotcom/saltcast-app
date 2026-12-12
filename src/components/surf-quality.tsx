import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui';
import { Colors } from '@/constants/theme';
import type { Spot } from '@/data/spots';
import type { HourForecast, TideEvent } from '@/lib/forecast';
import { PlanName, ShowLocal } from '@/lib/pro';
import { surfQuality } from '@/lib/verdict';
import { surfReadFor } from '@/lib/local-insights';
import { WindStateChip } from '@/components/local-extras';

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
  if (!unlocked && !ShowLocal) return null;
  if (!unlocked)
    return (
      <Pressable onPress={onLocked} style={styles.row} accessibilityRole="button" accessibilityLabel={`Wave quality with ${PlanName}`}>
        <Icon name="lock.fill" size={14} color={C.maybe} />
        <ThemedText type="small" themeColor="textSecondary" style={styles.text}>
          {PlanName} · wave quality, size and approximate frequency
        </ThemedText>
      </Pressable>
    );
  // Saltcast Local surf read in surfer lingo (user, 2026-12-10): size, surface, wind, sets, plus wind state and energy.
  const read = surfReadFor(hour, spot, tides);
  return (
    <View style={styles.row} accessibilityLabel={`Wave quality. ${q.blurb.split(' · ')[0]}, ${q.grade}. ${read?.line ?? ''}`}>
      <Icon name="water.waves" size={16} />
      <View style={[styles.text, { gap: 4 }]}>
        <ThemedText type="small">
          <ThemedText type="smallBold">
            {q.blurb.split(' · ')[0]} · {q.grade}
          </ThemedText>
          {read ? `: ${read.line}.` : ` · ${q.blurb.split(' · ').slice(1).join(' · ')}`}
          {tideWord(tides, hour.time)}
        </ThemedText>
        {read?.state || read?.energy ? (
          <View style={styles.chips}>
            {read.state ? <WindStateChip state={read.state} /> : null}
            {read.energy ? (
              <ThemedText type="small" themeColor="textSecondary">
                Energy {read.energy.kj} kJ, {read.energy.word}
              </ThemedText>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Locked Saltcast Local teaser for the other activities (user, 2026-12-09): one per activity, only real Local features. Free users only. */
const LocalTease: Record<string, string> = {
  fishing: 'Bite times: when the fish are most active all week',
  boating: 'Best window planner: the calmest boating hours for the whole week',
  sailing: 'Breeze windows: hour-by-hour wind for 7 days, not just 48 hours',
  paddling: "Your own limits: set the wind and waves you paddle in and get alerts when it's calm",
  diving: '14-day dive planner: spot calm-seas dive days up to 2 weeks out',
};

export function LocalTeaser({ activityId, onPress }: { activityId: string; onPress: () => void }) {
  const t = LocalTease[activityId];
  if (!t || !ShowLocal) return null;
  return (
    <Pressable onPress={onPress} style={styles.row} accessibilityRole="button" accessibilityLabel={`${t.split(':')[0]} with ${PlanName}`}>
      <Icon name="lock.fill" size={14} color={C.maybe} />
      <ThemedText type="small" themeColor="textSecondary" style={styles.text}>
        {t}, with {PlanName}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  text: { flexShrink: 1 },
  chips: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
