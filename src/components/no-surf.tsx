import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { nearestSurfSpot, type Spot } from '@/data/spots';
import { useSettings } from '@/state/settings';

const C = Colors.dark;

/** Grey "Not a surf spot" pill, in place of a rating, for towns with no known surf break. */
export function NoSurfPill({ large }: { large?: boolean }) {
  return (
    <View style={[styles.pill, large && styles.pillLarge]}>
      <ThemedText style={[styles.pillText, large && styles.pillTextLarge]}>Not a surf spot</ThemedText>
    </View>
  );
}

/** Why there's no surf rating here, and a button to the closest surf spot we rate. */
export function NoSurfNote({ spot }: { spot: Spot }) {
  const { setSpot, setFollowMe } = useSettings();
  const near = nearestSurfSpot(spot);
  return (
    <View style={{ gap: 8 }}>
      <ThemedText>{spot.name} isn&apos;t known for surfing, so we don&apos;t rate surf here.</ThemedText>
      {near ? (
        <Pressable
          onPress={() => {
            setSpot(near.spot.id);
            setFollowMe(false);
          }}
          style={styles.go}
          accessibilityRole="button"
          accessibilityLabel={`Open ${near.spot.name}, the closest surf spot`}>
          <ThemedText type="smallBold" style={{ color: C.background }}>
            Closest surf spot: {near.spot.name} (about {near.miles} mi)
          </ThemedText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2, alignSelf: 'flex-start', backgroundColor: '#5E7378' },
  pillLarge: { paddingHorizontal: 14, paddingVertical: 4, alignSelf: 'center' },
  pillText: { color: '#FFFFFF', fontWeight: 700, fontSize: 13, lineHeight: 18 },
  pillTextLarge: { fontSize: 16, lineHeight: 22 },
  go: { alignSelf: 'flex-start', backgroundColor: C.accent, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, minHeight: 44, justifyContent: 'center' },
});
