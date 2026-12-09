import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card, Icon } from '@/components/ui';
import type { Spot } from '@/data/spots';

/** Same text as the website's SURF_GUIDE under Best windows (user ask, 2026-12-09). */
const Guides = {
  east: {
    title: "What makes good surf on Florida's east coast",
    items: [
      ['Period', "9 seconds or more. Longer period means cleaner, more powerful waves. Under 7 s is usually weak, choppy wind swell."],
      ['Swell', "From the E to NE (SE for south-facing spots), about 2 to 5 ft. Storms well offshore, nor'easters that have moved out, and hurricane swells in fall are the best."],
      ['Wind', "Offshore, or no wind. West wind is the best and holds the faces up clean. Light wind in the early morning is next best. Onshore E wind over about 10 kt blows it out."],
      ['Tide', "The right tide for the break. Many beaches like mid tide, incoming. Sandbars matter a lot (New Smyrna Inlet, Sebastian Inlet)."],
    ],
    rule: 'Saltcast calls it Favorable at 2 ft or more, a 7 s period or longer, swell heading at the beach, and offshore, light or calm wind.',
  },
  gulf: {
    title: 'What makes good surf on the Gulf coast',
    items: [
      ['Period', "6 seconds or more is a good Gulf swell. 5 s is rideable. Under 4 s is wind chop."],
      ['Swell', "From the W to SW (S to SW in the Panhandle), about 2 to 4 ft. It only comes when a cold front or a tropical system pushes strong wind across the Gulf, so it's short and rare."],
      ['Wind', "Offshore, or no wind. The best session is usually right after the front passes: the swell is still running and the wind swings to the E or N and cleans it up. It often lasts only a few hours."],
      ['Tide', "Piers, jetties and sandbars make the best peaks, and they change after every storm. Check the cam."],
    ],
    rule: 'Saltcast calls it Favorable at 2 ft or more, a 5 s period or longer, swell heading at the beach, and offshore, light or calm wind.',
  },
};

/** Best windows tab, Surfing: the east coast or Gulf/Panhandle explainer for the spot (Gulf = beach faces 170° or more). */
export function SurfGuideCard({ spot }: { spot: Spot }) {
  const g = Guides[spot.facing >= 170 ? 'gulf' : 'east'];
  return (
    <Card>
      <View style={styles.titleRow}>
        <Icon name="figure.surfing" />
        <ThemedText style={styles.title}>{g.title}</ThemedText>
      </View>
      {g.items.map(([label, text]) => (
        <View key={label} style={styles.item}>
          <ThemedText themeColor="accent">•</ThemedText>
          <ThemedText style={{ flex: 1 }}>
            <ThemedText type="smallBold">{label}: </ThemedText>
            {text}
          </ThemedText>
        </View>
      ))}
      <ThemedText type="small" themeColor="textSecondary">
        {g.rule}
      </ThemedText>
    </Card>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 17, lineHeight: 22, fontWeight: 700, flexShrink: 1 },
  item: { flexDirection: 'row', gap: 8 },
});
