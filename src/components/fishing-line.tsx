import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui';
import { Colors } from '@/constants/theme';
import type { Spot } from '@/data/spots';
import { fishRead, speciesText } from '@/lib/fishing';
import type { Forecast, Water } from '@/lib/forecast';
import { PlanName } from '@/lib/pro';

const C = Colors.dark;

/**
 * Today tab, Fishing (user, 2026-12-11): "fishing right now" for the water picked (Inshore / Nearshore / Offshore)
 * and the time of day. Free: the tide (offshore: seas and ride) and the bite time now or next. Saltcast Local adds
 * what's likely biting, where to fish at this hour, clarity, wind against the tide or Gulf Stream, pressure and moon.
 * Free users get one locked row under it (it replaces the fishing Local teaser, so there's no double lock).
 */
export function FishingLine({
  forecast,
  index,
  spot,
  water,
  now,
  unlocked,
  onLocked,
}: {
  forecast: Forecast;
  index: number;
  spot: Spot;
  water: Water;
  now: number;
  unlocked: boolean;
  onLocked: () => void;
}) {
  const read = fishRead(forecast, index, spot, water, now);
  if (!read) return null;
  const fish = unlocked ? speciesText(read, water) : '';
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.row} accessibilityLabel={`Fishing right now. ${read.head}. ${read.bite?.text ?? ''}. ${unlocked ? read.points.join('. ') : ''}`}>
        <Icon name="fish" size={16} />
        <View style={styles.body}>
          <ThemedText type="smallBold">{read.head}</ThemedText>
          {read.bite || fish ? (
            <View style={styles.chips}>
              {read.bite ? (
                <View style={[styles.chip, { backgroundColor: read.bite.now ? C.go : 'rgba(255,255,255,0.10)' }]}>
                  <ThemedText type="smallBold" style={{ color: read.bite.now ? '#0B2530' : C.text }}>
                    {read.bite.text}
                  </ThemedText>
                </View>
              ) : null}
              {fish ? (
                <ThemedText type="small" themeColor="textSecondary" style={styles.text}>
                  {fish}
                </ThemedText>
              ) : null}
            </View>
          ) : null}
          {unlocked
            ? read.points.map((p) => (
                <View key={p} style={styles.point}>
                  <View style={styles.dot} />
                  <ThemedText type="small" style={styles.pointText}>
                    {p}
                  </ThemedText>
                </View>
              ))
            : null}
        </View>
      </View>
      {unlocked ? null : (
        <Pressable onPress={onLocked} style={styles.row} accessibilityRole="button" accessibilityLabel={`What's biting and where, with ${PlanName}`}>
          <Icon name="lock.fill" size={14} color={C.maybe} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.text}>
            {`${PlanName} · what's biting, where to fish now, clarity, pressure and bite times all week`}
          </ThemedText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  text: { flexShrink: 1 },
  chips: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  // flex: 1 (not just flexShrink) so iOS wraps long bullets instead of clipping them at the card edge (user, 2026-12-11).
  body: { flex: 1, minWidth: 0, gap: 6 },
  point: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, alignSelf: 'stretch' },
  pointText: { flex: 1, minWidth: 0 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.accent, marginTop: 8 },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
});
