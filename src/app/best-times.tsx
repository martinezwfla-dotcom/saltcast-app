import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { TideFishingCard, WaterPicker } from '@/components/extras';
import { ThemedText } from '@/components/themed-text';
import { SurfGuideCard } from '@/components/surf-guide';
import { ActivityPicker, Card, Disclaimer, Header, Icon, Screen, VerdictColor, VerdictPill, WebsiteButton } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { getActivity } from '@/data/activities';
import { getSpot, notSurfSpot } from '@/data/spots';
import { NoSurfNote } from '@/components/no-surf';
import { SaltcastTips } from '@/components/saltcast-tips';
import { useForecast } from '@/hooks/use-forecast';
import { useNow } from '@/hooks/use-now';
import { findBestWindows } from '@/lib/best-times';
import { useTropical } from '@/lib/tropical';
import { waterFor } from '@/lib/forecast';
import { clock, compass, height, timeRange, windSpeed } from '@/lib/format';
import { useSettings } from '@/state/settings';
import { usePro } from '@/state/pro';
import { UnlockRow } from '@/components/paywall';
import { PlanName } from '@/lib/pro';

export default function BestTimesScreen() {
  const { activityId, spotId, units, setActivity, water: chosenWater, setWater } = useSettings();
  const water = waterFor(chosenWater, activityId);
  const activity = getActivity(activityId);
  const now = useNow();
  const { spot } = useTropical(getSpot(spotId), now);
  const { forecast, loading, error, refresh } = useForecast(spotId, water);
  const [open, setOpen] = useState<number>();
  const { isPro, limits } = usePro();
  const span = limits.bestHours >= 7 * 24 ? 'next 7 days' : `next ${limits.bestHours} hours`;

  // A week holds more good windows than 48 hours, so Saltcast Local lists more of them.
  const windows = forecast ? findBestWindows(forecast, activity, spot, now, isPro ? 8 : 4, limits.bestHours) : [];

  return (
    <Screen refreshControl={<RefreshControl refreshing={loading && !!forecast} onRefresh={refresh} tintColor={Colors.dark.accent} />}>
      <Header title="Best windows" subtitle={`${span[0].toUpperCase()}${span.slice(1)}`} />
      {/* The town, big and clear, so it's obvious which place these windows are for (user, 2026-12-12). */}
      <View style={styles.town}>
        <Icon name="mappin.and.ellipse" size={18} color={Colors.dark.accent} />
        <ThemedText style={styles.townName} numberOfLines={2}>
          {spot.name}
        </ThemedText>
      </View>
      <ActivityPicker value={activityId} onChange={setActivity} />
      <WaterPicker value={chosenWater} onChange={setWater} activityId={activityId} />

      {!forecast ? (
        <Card style={styles.center}>
          {error ? <ThemedText>Couldn&apos;t load the forecast. Pull down to try again.</ThemedText> : <ActivityIndicator color={Colors.dark.accent} />}
        </Card>
      ) : notSurfSpot(activityId, spot) ? (
        <Card>
          <ThemedText style={styles.title}>Not a surf spot</ThemedText>
          <NoSurfNote spot={spot} />
        </Card>
      ) : windows.length === 0 ? (
        <Card>
          <ThemedText style={styles.title}>No good windows</ThemedText>
          <ThemedText themeColor="textSecondary">
            Conditions don&apos;t look right for {activity.name.toLowerCase()} at {spot.name} in daylight over the {span}.
            Try another spot or activity.
          </ThemedText>
        </Card>
      ) : (
        windows.map((w) => {
          const expanded = open === w.start;
          return (
            <Pressable key={w.start} onPress={() => setOpen(expanded ? undefined : w.start)} accessibilityRole="button">
              <Card>
                <View style={styles.row}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <ThemedText style={styles.title}>{timeRange(w.start, w.end, forecast.utcOffset, now)}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {w.hours[0].rating.reasons.length ? w.hours[0].rating.reasons.join(' · ') : 'Conditions look good'}
                    </ThemedText>
                  </View>
                  <VerdictPill verdict={w.verdict} />
                  <Icon name={expanded ? 'chevron.up' : 'chevron.down'} size={14} />
                </View>
                {expanded ? (
                  <View style={styles.detail}>
                    {w.hours.map(({ hour, rating }) => (
                      <View key={hour.time} style={styles.hourRow}>
                        <View style={[styles.dot, { backgroundColor: VerdictColor[rating.verdict] }]} />
                        <ThemedText type="smallBold" style={styles.hourTime}>
                          {clock(hour.time, forecast.utcOffset)}
                        </ThemedText>
                        <ThemedText type="small" style={{ flex: 1 }}>
                          {windSpeed(hour.wind, units)} {compass(hour.windDir)}, seas {height(hour.waveHeight, units)}
                          {hour.precipChance != null ? `, ${hour.precipChance}% rain` : ''}
                        </ThemedText>
                      </View>
                    ))}
                  </View>
                ) : null}
              </Card>
            </Pressable>
          );
        })
      )}

      {forecast && !isPro && !notSurfSpot(activityId, spot) ? <UnlockRow text={`See the full week of best windows with ${PlanName}`} /> : null}

      {forecast && activityId === 'fishing' ? (
        <TideFishingCard forecast={forecast} spot={spot} now={now} days={Math.round(limits.bestHours / 24)} />
      ) : null}
      {forecast && !isPro && activityId === 'fishing' ? <UnlockRow text={`See bite times for the full week with ${PlanName}`} /> : null}

      {activityId === 'surfing' && !notSurfSpot(activityId, spot) ? <SurfGuideCard spot={spot} /> : null}

      <SaltcastTips activityId={activityId} />

      <WebsiteButton />
      <Disclaimer />
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', paddingVertical: Spacing.five },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  title: { fontSize: 17, lineHeight: 22, fontWeight: 700 },
  town: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: -Spacing.two },
  townName: { flex: 1, minWidth: 0, fontSize: 22, lineHeight: 28, fontWeight: 700, color: Colors.dark.accent },
  detail: { gap: 6, paddingTop: Spacing.two, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.dark.border },
  hourRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  hourTime: { width: 48 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
