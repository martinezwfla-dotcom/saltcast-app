import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui';
import { Colors } from '@/constants/theme';
import type { Spot } from '@/data/spots';
import { fishRead } from '@/lib/fishing';
import type { Forecast, Water } from '@/lib/forecast';
import { PlanName, ShowLocal } from '@/lib/pro';

const C = Colors.dark;

/**
 * Today tab, Fishing (user, 2026-12-11): "fishing right now" for the water picked (Inshore / Nearshore / Offshore)
 * and the time of day, inside the rating card's NowPanel. Free: the tide (offshore: seas and ride) and the bite time
 * now or next. Saltcast Local adds what's likely biting (pills) and tagged rows: where to fish at this hour, water,
 * wind, pressure and moon. Free users get one locked row (it replaces the fishing Local teaser, so no double lock).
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
  const fish = unlocked ? read.species : [];
  const bottom = unlocked && water === 'off';
  return (
    <View style={styles.wrap} accessibilityLabel={`${read.head}. ${read.bite?.text ?? ''}. ${unlocked ? read.points.map((p) => `${p.tag}: ${p.text}`).join('. ') : ''}`}>
      <ThemedText style={styles.head}>{read.head}</ThemedText>
      {read.bite ? (
        <View style={styles.pills}>
          <View style={[styles.chip, read.bite.now ? styles.chipNow : null]}>
            <ThemedText type="smallBold" style={{ color: read.bite.now ? '#0B2530' : C.text }}>
              {read.bite.text}
            </ThemedText>
          </View>
        </View>
      ) : null}
      {fish.length || bottom ? (
        <View style={styles.pills}>
          {fish.map((f) => (
            <View key={f} style={styles.fish}>
              <ThemedText type="small" style={styles.fishText}>
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </ThemedText>
            </View>
          ))}
          {bottom ? (
            <View style={styles.fish}>
              <ThemedText type="small" style={styles.fishText}>
                Grouper + snapper (bottom)
              </ThemedText>
            </View>
          ) : null}
        </View>
      ) : null}
      {unlocked ? (
        <View style={styles.rows}>
          {read.points.map((p) => (
            <View key={p.tag + p.text} style={styles.row}>
              <ThemedText type="smallBold" style={styles.tag}>
                {p.tag.toUpperCase()}
              </ThemedText>
              <ThemedText type="small" style={styles.rowText}>
                {p.text}
              </ThemedText>
            </View>
          ))}
        </View>
      ) : !ShowLocal ? null : (
        <Pressable onPress={onLocked} style={styles.lock} accessibilityRole="button" accessibilityLabel={`What's biting and where, with ${PlanName}`}>
          <Icon name="lock.fill" size={14} color={C.maybe} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.rowText}>
            {`${PlanName} · what's biting, where to fish now, clarity, pressure and bite times all week`}
          </ThemedText>
        </Pressable>
      )}
    </View>
  );
}

// flex: 1 + minWidth: 0 on every text that can wrap: iOS clips or mis-measures text that only has flexShrink (user, 2026-12-11).
const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', gap: 10 },
  head: { fontWeight: '700', fontSize: 17, lineHeight: 22 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, backgroundColor: 'rgba(255,255,255,0.10)' },
  chipNow: { backgroundColor: C.go },
  fish: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, borderWidth: 1, borderColor: 'rgba(63,193,201,0.45)', backgroundColor: 'rgba(63,193,201,0.10)' },
  fishText: { color: '#BFEDEF' },
  rows: { alignSelf: 'stretch', gap: 8, paddingTop: 2, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(159,216,220,0.18)' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, alignSelf: 'stretch', paddingTop: 6 },
  tag: { width: 78, fontSize: 11, letterSpacing: 0.8, color: C.accent, paddingTop: 2 },
  rowText: { flex: 1, minWidth: 0 },
  lock: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, alignSelf: 'stretch' },
});
