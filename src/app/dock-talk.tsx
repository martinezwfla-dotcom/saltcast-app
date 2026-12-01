import { StyleSheet, View } from 'react-native';

import { CatchOfTheWeek } from '@/components/catch';
import { LocalCard } from '@/components/extras';
import { MerchBanner } from '@/components/merch-banner';
import { ThemedText } from '@/components/themed-text';
import { ActivityPicker, Card, Disclaimer, Header, Icon, Screen, WebsiteButton } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { getActivity } from '@/data/activities';
import { currentMonth } from '@/data/monthly';
import { getSpot } from '@/data/spots';
import { useSettings } from '@/state/settings';

export default function DockTalkScreen() {
  const { activityId, setActivity, spotId } = useSettings();
  const spot = getSpot(spotId);
  const activity = getActivity(activityId);
  const month = currentMonth();

  return (
    <Screen>
      <Header title="Dock Talk" subtitle="Local know-how for Florida waters" />
      <WebsiteButton />
      <ActivityPicker value={activityId} onChange={setActivity} />

      <ThemedText type="smallBold">Around {spot.name}</ThemedText>
      <LocalCard spot={spot} activityId={activityId} />

      <Card>
        <ThemedText style={styles.title}>Big picture · {month.name}</ThemedText>
        <ThemedText themeColor="textSecondary">{month.tips.general}</ThemedText>
      </Card>

      <Card>
        <View style={styles.titleRow}>
          <Icon name={activity.icon} />
          <ThemedText style={styles.title}>
            {activity.name} in {month.name}
          </ThemedText>
        </View>
        <ThemedText themeColor="textSecondary">{month.tips[activity.id]}</ThemedText>
      </Card>

      <Card>
        <View style={styles.titleRow}>
          <Icon name={activity.icon} />
          <ThemedText style={styles.title}>{activity.name} tips, all year</ThemedText>
        </View>
        {activity.tips.map((tip) => (
          <View key={tip} style={styles.tip}>
            <ThemedText themeColor="accent">•</ThemedText>
            <ThemedText style={{ flex: 1 }}>{tip}</ThemedText>
          </View>
        ))}
      </Card>

      <CatchOfTheWeek activityId={activityId} />

      <MerchBanner />

      <Disclaimer />
    </Screen>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  title: { fontSize: 17, lineHeight: 22, fontWeight: 700 },
  tip: { flexDirection: 'row', gap: Spacing.two },
});
