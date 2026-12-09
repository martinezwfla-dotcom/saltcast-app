import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card, Icon } from '@/components/ui';
import type { Spot } from '@/data/spots';

/** Same text as the website's SURF_GUIDE under Best windows (user ask, 2026-12-09). */
const Guides = {
  east: {
    title: "What makes good surf on Florida's east coast",
    items: [
      ['Period', '9 seconds or more is real groundswell, with power and shape. 7 to 8 s is fun. Under 7 s is weak wind swell, and under 5 s is just chop.'],
      ['Swell direction', "NE to E is best (SE for beaches that face more south). Nor'easters that have moved offshore and hurricanes well out at sea send the best swell, mostly in fall and winter."],
      ['Size', '2 to 5 ft is the fun range for most surfers. Over 8 ft is for experienced surfers only.'],
      ['Wind', 'Offshore wind from the W holds the faces up clean. Calm early mornings are next best. A cross wind makes it bumpy, and onshore E wind over about 10 kt blows it out.'],
      ['Tide', 'Many beaches work best around mid tide on the incoming. Sandbars and inlets like New Smyrna and Sebastian change with every storm, so check the cam.'],
    ],
    rule: 'Saltcast calls it Favorable at 2 ft or more, a 7 s period or longer, swell heading at the beach, and offshore, light or calm wind.',
  },
  gulf: {
    title: 'What makes good surf on the Gulf coast',
    items: [
      ['When it happens', 'Gulf swell is short and rare. Surf shows up when a cold front or a tropical system pushes strong W to SW wind across the Gulf (S to SW in the Panhandle).'],
      ['The window', 'The best session is usually right after the front passes. The swell is still running and the wind swings around to the E or N, offshore, and cleans it up. It often lasts only a few hours.'],
      ['Period', '6 s or more is a good Gulf swell. 5 s is rideable. Under 4 s is wind chop.'],
      ['Size', '2 ft or more to be worth the paddle.'],
      ['Where', 'Piers and jetties hold the best sandbars, so check the cam.'],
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
