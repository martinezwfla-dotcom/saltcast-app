import { StyleSheet, View } from 'react-native';

import { PinRow } from '@/components/pin-row';
import { ThemedText } from '@/components/themed-text';
import { Card, Icon } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { getActivity, type ActivityId } from '@/data/activities';
import { currentMonth } from '@/data/monthly';

/** Saltcast Tips for the chosen activity: this month's big picture, this month for the activity, and year-round tips. */
export function SaltcastTips({ activityId }: { activityId: ActivityId }) {
  const activity = getActivity(activityId);
  const month = currentMonth();
  return (
    <PinRow icon="lightbulb.fill" title="Saltcast Tips" sub={`${activity.name} in ${month.name}`}>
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
    </PinRow>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  title: { fontSize: 17, lineHeight: 22, fontWeight: 700 },
  tip: { flexDirection: 'row', gap: Spacing.two },
});
