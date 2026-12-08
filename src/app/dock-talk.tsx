import { type ReactNode, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { CatchOfTheWeek } from '@/components/catch';
import { LocalCard } from '@/components/extras';
import { MerchBanner } from '@/components/merch-banner';
import { SaltSocial } from '@/components/social/salt-social';
import { ThemedText } from '@/components/themed-text';
import { ActivityPicker, Card, Disclaimer, Icon, Screen, WebsiteButton } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { getActivity } from '@/data/activities';
import { currentMonth } from '@/data/monthly';
import { getSpot } from '@/data/spots';
import { useSettings } from '@/state/settings';

const C = Colors.dark;

/**
 * Salt Social tab (was Dock Talk; the route keeps its name so sign-in links saltcast://dock-talk land here).
 * Community posts on top; Pics, Tips and Around <spot> are pinned rows that open in place, like the website.
 */
export default function DockTalkScreen() {
  const { activityId, setActivity, spotId } = useSettings();
  const spot = getSpot(spotId);
  const activity = getActivity(activityId);
  const month = currentMonth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const pinned = (
    <View style={styles.pins}>
      <Pin icon="camera.fill" title="Share Your Saltcast Pics" sub="Catch of the Week and photos">
        <CatchOfTheWeek activityId={activityId} />
      </Pin>
    </View>
  );

  // Tips and Around <spot> sit below the posts so the feed comes first (user, 2026-12-08).
  const after = (
    <View style={styles.after}>
      <ThemedText style={styles.moreTitle}>More from Saltcast</ThemedText>
      <Pin icon="lightbulb.fill" title="Saltcast Tips" sub={`${activity.name} in ${month.name}`}>
        <ActivityPicker value={activityId} onChange={setActivity} />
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
      </Pin>
      <Pin icon="mappin.and.ellipse" title={`Around ${spot.name}`} sub="Nearby places, live cams, local report">
        <LocalCard spot={spot} activityId={activityId} />
      </Pin>
    </View>
  );

  return (
    <Screen
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={C.accent}
          onRefresh={() => {
            setRefreshing(true);
            setRefreshKey((k) => k + 1);
            setTimeout(() => setRefreshing(false), 800);
          }}
        />
      }>
      <SaltSocial refreshKey={refreshKey} pinned={pinned} after={after} />
      <WebsiteButton />
      <MerchBanner />
      <Disclaimer />
    </Screen>
  );
}

/** A one-line row that opens its content in place (the website's pinned bars). */
function Pin({ icon, title, sub, children }: { icon: React.ComponentProps<typeof Icon>['name']; title: string; sub: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.pin, open && { borderColor: C.accent }]}>
      <Pressable onPress={() => setOpen(!open)} style={styles.pinHead} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <Icon name={icon} size={20} />
        <View style={{ flex: 1 }}>
          <ThemedText style={{ fontWeight: 700 }}>{title}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {sub}
          </ThemedText>
        </View>
        <Icon name={open ? 'chevron.up' : 'chevron.down'} size={16} />
      </Pressable>
      {open ? <View style={styles.pinBody}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  title: { fontSize: 17, lineHeight: 22, fontWeight: 700 },
  tip: { flexDirection: 'row', gap: Spacing.two },
  pins: { gap: Spacing.two, marginTop: Spacing.three },
  after: { gap: Spacing.two, marginTop: Spacing.five },
  moreTitle: { fontSize: 20, lineHeight: 26, fontWeight: 800 },
  pin: { backgroundColor: C.backgroundElement, borderWidth: 1, borderColor: C.border, borderRadius: 12, overflow: 'hidden' },
  pinHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: 12, paddingVertical: 10, minHeight: 56 },
  pinBody: { paddingHorizontal: Spacing.two, paddingBottom: Spacing.two, gap: Spacing.two },
});
