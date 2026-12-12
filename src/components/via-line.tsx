import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { makeCustomSpot, type Spot } from '@/data/spots';
import { useSettings } from '@/state/settings';

const C = Colors.dark;

/**
 * Inland places (2026-12-12, user, same as the website): one line under the town name saying which coastal town the
 * water readings come from, and a button that opens that town like a searched place.
 */
export function ViaLine({ spot }: { spot: Spot }) {
  const { addCustomSpot, setFollowMe } = useSettings();
  const v = spot.via;
  if (!v) return null;
  return (
    <View style={styles.wrap}>
      <ThemedText type="small" themeColor="textSecondary">
        Water conditions from <ThemedText type="smallBold">{v.name}</ThemedText>, {v.miles} mi {v.dir}, the nearest coastal town.
      </ThemedText>
      <Pressable
        onPress={() => {
          setFollowMe(false);
          addCustomSpot(makeCustomSpot({ id: Math.round(v.lat * 1000) * 1e6 + Math.round(Math.abs(v.lon) * 1000), name: v.name, latitude: v.lat, longitude: v.lon }));
        }}
        style={styles.btn}
        accessibilityRole="button"
        accessibilityLabel={`Show ${v.name}`}>
        <ThemedText type="smallBold" style={{ color: C.accent }}>
          Show {v.name}
        </ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, marginTop: 4 },
  btn: { alignSelf: 'flex-start', borderWidth: 1, borderColor: C.accent, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, minHeight: 40, justifyContent: 'center' },
});
