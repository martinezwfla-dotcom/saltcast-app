import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, RefreshControl, Share, StyleSheet, View } from 'react-native';

import { LightningBanner } from '@/components/lightning-banner';
import { MerchBanner } from '@/components/merch-banner';
import { ForecastCharts } from '@/components/charts';
import { Welcome } from '@/components/welcome';

import { ConditionsGrid, DailyForecast, HourlyStrip, TideCard } from '@/components/conditions';
import { TrendText } from '@/components/trend-text';
import { WeatherBackdrop } from '@/components/weather-backdrop';
import { BuoyCard, SafetyAlerts, WaterPicker } from '@/components/extras';
import { ThemedText } from '@/components/themed-text';
import { hourKind, SkyIcon } from '@/components/sky-icon';
import { ActivityPicker, Card, Disclaimer, Icon, LockedScorePill, openWebsite, Screen, ScorePill, VerdictPill, WebsiteButton } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { getActivity } from '@/data/activities';
import { getSpot, notSurfSpot } from '@/data/spots';
import { useForecast } from '@/hooks/use-forecast';
import { useNow } from '@/hooks/use-now';
import { findBestWindows } from '@/lib/best-times';
import { summarizeDays } from '@/lib/daily';
import { nowLine, skyNow } from '@/lib/why';
import { HourDetailCard, LocalPitch, SwellStrip } from '@/components/local-extras';
import { MoonCalendar } from '@/components/moon-calendar';
import { nextFavorable, useYesterday } from '@/lib/local-insights';
import { localMidnight, sunTimes } from '@/lib/astro';
import { currentHourIndex, waterFor, WaterLabels } from '@/lib/forecast';
import { clock, compass, dayLabel, degrees, height, temperature, timeRange, windSpeed } from '@/lib/format';
import { nearestArea } from '@/data/local';
import { useTropical } from '@/lib/tropical';
import { rateHour, VerdictLabel } from '@/lib/verdict';
import { NoSurfNote, NoSurfPill } from '@/components/no-surf';
import { ViaLine } from '@/components/via-line';
import { LocalTeaser, SurfQualityLine } from '@/components/surf-quality';
import { FishingLine } from '@/components/fishing-line';
import { CardFlorida, NowPanel } from '@/components/now-panel';
import { useAutoAlerts } from '@/lib/auto-alerts';
import { useSettings } from '@/state/settings';
import { usePro } from '@/state/pro';
import { UnlockRow } from '@/components/paywall';
import { FreeLimits, LocalLimits, PlanName } from '@/lib/pro';

export default function TodayScreen() {
  const { activityId, spotId, units, setActivity, favorites, toggleFavorite, water: chosenWater, setWater, loaded, onboarded } = useSettings();
  const { onStar } = useAutoAlerts();
  const { isPro, limits, openPaywall, showLocal } = usePro();
  const [cardSize, setCardSize] = useState({ w: 0, h: 0 });
  const water = waterFor(chosenWater, activityId);
  const favorite = favorites.includes(spotId);
  const activity = getActivity(activityId);
  const baseSpot = getSpot(spotId);
  // The hour picked on the hour strip or the charts; both stay in step.
  const [sel, setSel] = useState(0);
  // Saltcast Local: tapping an hour on the strip also opens its detail card.
  const [hourCard, setHourCard] = useState(false);
  const [calOpen, setCalOpen] = useState(false);
  const [dayOpen, setDayOpen] = useState<number | null>(null);
  const { forecast, loading, error, refresh, offline } = useForecast(spotId, water);
  const now = useNow();
  const { spot, now: tropical } = useTropical(baseSpot, now);

  const index = forecast ? currentHourIndex(forecast, now) : 0;
  // The forecast's day/night flag is per hour (the sunrise hour counts as night), so the card goes by the real
  // sunrise and sunset right now instead.
  const hour = useMemo(() => {
    const h = forecast?.hours[index];
    if (!h || !forecast) return h;
    const st = sunTimes(localMidnight(now, forecast.utcOffset), spot.lat, spot.lon);
    if (st.rise == null || st.set == null) return h;
    const up = now >= st.rise && now < st.set;
    return up === h.isDay ? h : { ...h, isDay: up };
  }, [forecast, index, now, spot.lat, spot.lon]);
  const rating = hour ? rateHour(hour, activity, spot) : undefined;
  // Surfing at a town with no surf break: no rating, a note and the closest surf spot instead.
  const noSurf = notSurfSpot(activityId, spot);
  const nextBest = forecast ? findBestWindows(forecast, activity, spot, now, 1, limits.bestHours)[0] : undefined;
  const days = forecast ? summarizeDays(forecast, activity, spot, now, limits.forecastDays) : [];
  // The high/low under the town is always the town's own (the beach forecast), whichever water is picked (user, 2026-12-11).
  const { forecast: townForecast } = useForecast(spotId, 'near');
  const townToday = townForecast ? summarizeDays(townForecast, activity, spot, now, 1)[0] : undefined;
  const townHigh = townToday?.high ?? null;
  const townLow = townToday?.low ?? null;
  // Offshore: say how much warmer or cooler it runs out there than in town.
  const offDiff = (a: number | null | undefined, b: number | null) => (a != null && b != null ? Math.round((a - b) * (units === 'metric' ? 5 / 9 : 1)) : null);
  const offHighDiff = water === 'off' ? offDiff(days[0]?.high, townHigh) : null;
  const offLowDiff = water === 'off' ? offDiff(days[0]?.low, townLow) : null;
  const diffWord = (d: number, what: string) => (d === 0 ? `${what} about the same` : `${what} ${Math.abs(d)}° ${d > 0 ? 'warmer' : 'cooler'}`);
  const yesterday = useYesterday(spot, water, forecast, index, activity, days);
  // Saltcast Local: when it's next Favorable (or how long it stays Favorable).
  const nextFav = forecast && limits.score && !noSurf ? nextFavorable(forecast, activity, spot, index, limits.bestHours) : null;
  // Free surfing: the conditions line is weather and wind only; the surf read is a Saltcast Local feature (user, 2026-12-10).
  const freeSurfLine = hour
    ? [skyNow(hour), `wind ${windSpeed(hour.wind, units)}${hour.windDir != null ? ` ${compass(hour.windDir)}` : ''}`].filter(Boolean).join(', ')
    : '';
  return (
    <Screen refreshControl={<RefreshControl refreshing={loading && !!forecast} onRefresh={refresh} tintColor={Colors.dark.accent} />}>
      <View style={styles.header}>
        <Pressable onPress={openWebsite} accessibilityRole="link" accessibilityLabel="Saltcast Florida, opens saltcastflorida.com">
          <Image source={require('@/assets/images/logo-header.png')} style={styles.logo} contentFit="contain" />
        </Pressable>
        <View style={styles.spotGroup}>
          <Pressable
            onPress={() => router.navigate('/spots')}
            style={({ pressed }) => [styles.spotButton, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel={`Location: ${spot.name}. Tap to change location`}>
            <Icon name="mappin.and.ellipse" size={22} color={Colors.dark.accent} />
            <View style={{ flexShrink: 1 }}>
              <ThemedText style={styles.spotName} numberOfLines={1}>
                {spot.name}
              </ThemedText>
              <View style={styles.changeRow}>
                <ThemedText type="smallBold" style={{ color: Colors.dark.accent }}>
                  Change location
                </ThemedText>
                <Icon name="chevron.down" size={12} color={Colors.dark.accent} />
              </View>
            </View>
          </Pressable>
          <Pressable
            onPress={() => {
              onStar(spotId);
              toggleFavorite(spotId);
            }}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={favorite ? `Remove ${spot.name} from favorites` : `Add ${spot.name} to favorites`}>
            <Icon name={favorite ? 'star.fill' : 'star'} size={20} color={favorite ? Colors.dark.maybe : Colors.dark.textSecondary} />
          </Pressable>
        </View>
      </View>

      {loaded && !onboarded ? <Welcome /> : null}

      <ActivityPicker value={activityId} onChange={setActivity} />
      <WaterPicker value={chosenWater} onChange={setWater} activityId={activityId} />

      {!forecast ? (
        <Card style={styles.center}>
          {error ? (
            <>
              <ThemedText>Couldn&apos;t load the forecast. {error}</ThemedText>
              <Pressable onPress={refresh} style={styles.retry} accessibilityRole="button">
                <ThemedText type="smallBold" style={{ color: Colors.dark.background }}>
                  Try again
                </ThemedText>
              </Pressable>
            </>
          ) : (
            <ActivityIndicator color={Colors.dark.accent} />
          )}
        </Card>
      ) : hour && rating ? (
        <>
          <Card style={styles.verdictCard} onLayout={(e) => setCardSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
            <WeatherBackdrop hour={hour} />
            {/* Florida glows behind the whole card, sized to fit it (user, 2026-12-12). */}
            <CardFlorida spot={spot} width={cardSize.w} height={cardSize.h} />
            <View style={styles.verdictRow}>
              <View style={styles.townCol}>
                <ThemedText style={styles.townName} numberOfLines={2}>
                  {spot.name}
                </ThemedText>
                {/* Today's high and low air temperature, easy to see next to the town (free, user 2026-12-11). */}
                {townHigh != null && townLow != null ? (
                  <View style={styles.hiLoRow} accessible accessibilityLabel={`Today's high in ${spot.name} ${degrees(townHigh, units)}, low ${degrees(townLow, units)}`}>
                    <ThemedText style={styles.hiLoText}>
                      <ThemedText style={[styles.hiLoText, styles.hiLoKey]}>H </ThemedText>
                      {degrees(townHigh, units)}
                    </ThemedText>
                    <ThemedText style={[styles.hiLoText, styles.hiLoKey]}>·</ThemedText>
                    <ThemedText style={styles.hiLoText}>
                      <ThemedText style={[styles.hiLoText, styles.hiLoKey]}>L </ThemedText>
                      {degrees(townLow, units)}
                    </ThemedText>
                  </View>
                ) : null}
                {offHighDiff != null && offLowDiff != null ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    Offshore: {diffWord(offHighDiff, 'high')}, {diffWord(offLowDiff, 'low')}
                  </ThemedText>
                ) : null}
              </View>
              <View style={styles.verdictSide}>
                {noSurf ? (
                  <NoSurfPill large />
                ) : (
                  <>
                    <VerdictPill verdict={rating.verdict} large />
                    {/* The 0-100 score is a Saltcast Local feature (user, 2026-12-08); the rating itself stays free. */}
                    {limits.score ? <ScorePill verdict={rating.verdict} score={rating.shown} /> : <LockedScorePill onPress={openPaywall} />}
                  </>
                )}
              </View>
            </View>
            {/* Inland places: which coastal town the water readings come from (user, 2026-12-12). */}
            <ViaLine spot={spot} />
            {/* The "right now" details in one glass panel with Florida and the spot behind them, every activity (user, 2026-12-11). */}
            <NowPanel title={`${activity.name} right now`} sub={`${spot.region} · ${WaterLabels[water].label}`}>
            {noSurf ? <NoSurfNote spot={spot} /> : null}
            {/* Surfing: how good the waves are right now (Saltcast Local; free users see a locked teaser). */}
            {activityId === 'surfing' && !noSurf ? (
              <SurfQualityLine hour={hour} spot={spot} tides={forecast.tides} unlocked={limits.score} onLocked={openPaywall} />
            ) : null}
            {/* Fishing: tide, bite time and (Saltcast Local) what's biting and where, by water and time of day (user, 2026-12-11). */}
            {activityId === 'fishing' ? (
              <FishingLine forecast={forecast} index={index} spot={spot} water={water} now={now} unlocked={limits.score} onLocked={openPaywall} />
            ) : null}
            {activityId !== 'surfing' && activityId !== 'fishing' && !limits.score ? <LocalTeaser activityId={activityId} onPress={openPaywall} /> : null}
            {noSurf ? null : (
            <View style={styles.nowLine}>
              <SkyIcon kind={hourKind(hour)} size={26} />
              <ThemedText style={{ flex: 1, minWidth: 0 }}>
                {activityId === 'surfing' && !limits.score ? `${freeSurfLine.charAt(0).toUpperCase()}${freeSurfLine.slice(1)}.` : nowLine(hour, rating.reasons)}
              </ThemedText>
            </View>
            )}
            {!noSurf && rating.warning ? (
              <View style={styles.rainWarn}>
                <ThemedText style={styles.rainWarnText}>{rating.warning}</ThemedText>
              </View>
            ) : null}
            </NowPanel>
            {!noSurf && days[0]?.trend ? (
              <View style={styles.nowLine}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.todayTag}>
                  TODAY
                </ThemedText>
                <TrendText steps={days[0].trend} utcOffset={forecast.utcOffset} />
              </View>
            ) : null}
            {nextFav ? (
              <View style={styles.nextBest}>
                <Icon name="sparkles" size={14} color={Colors.dark.go} />
                <ThemedText type="smallBold" style={{ color: Colors.dark.go }}>
                  {nextFav.now
                    ? `Favorable now until ${clock(nextFav.until!, forecast.utcOffset)}`
                    : `Next Favorable: ${dayLabel(nextFav.time, forecast.utcOffset, now)} ${clock(nextFav.time, forecast.utcOffset)}`}
                </ThemedText>
              </View>
            ) : limits.score && !noSurf ? (
              <ThemedText type="small" themeColor="textSecondary">
                No Favorable daylight hours in the next 7 days.
              </ThemedText>
            ) : null}
            {/* Saltcast Local: sea temperature and how much it moved since yesterday. */}
            {limits.score && hour.waterTemp != null && water !== 'inshore' ? (
              <View style={styles.nextBest}>
                <Icon name="thermometer.medium" size={14} />
                <ThemedText type="small">
                  Water {temperature(hour.waterTemp, units)}
                  {yesterday?.waterChange != null
                    ? Math.abs(yesterday.waterChange) < 0.5
                      ? ', same as yesterday'
                      : `, ${yesterday.waterChange > 0 ? 'up' : 'down'} ${Math.round(Math.abs(yesterday.waterChange) * (units === 'metric' ? 5 / 9 : 1))}° since yesterday`
                    : ''}
                </ThemedText>
              </View>
            ) : null}
            {offline ? (
              <ThemedText type="small" style={{ color: Colors.dark.maybe }}>
                No connection. Showing the forecast saved at {clock(forecast.fetchedAt, forecast.utcOffset)}. Pull down to try again.
              </ThemedText>
            ) : null}
            {noSurf ? null : nextBest ? (
              <Pressable onPress={() => router.navigate('/best-times')} style={styles.nextBest}>
                <Icon name="clock" size={14} />
                <ThemedText type="small">
                  Best window: {timeRange(nextBest.start, nextBest.end, forecast.utcOffset, now)} ({VerdictLabel[nextBest.verdict]})
                </ThemedText>
              </Pressable>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                No good daylight window in the {limits.bestHours > 96 ? 'next 7 days' : `next ${limits.bestHours} hours`}.
              </ThemedText>
            )}
            {noSurf ? null : (
            <Pressable
              onPress={() => {
                const near = nearestArea(spot.lat, spot.lon);
                const slug = near?.exact ? near.area.slug : undefined;
                const url = slug ? `https://saltcastflorida.com/spots/${slug}/` : 'https://saltcastflorida.com/';
                Share.share({
                  message: `${spot.name} ${activity.name.toLowerCase()} right now: ${VerdictLabel[rating.verdict]}. Wind ${compass(hour.windDir)} ${windSpeed(hour.wind, units)}, seas ${height(hour.waveHeight, units)}. Check it on Saltcast Florida: ${url}\n\nGet the free Saltcast Florida app: https://apps.apple.com/app/id6827294779`,
                }).catch(() => {});
              }}
              style={styles.share}
              accessibilityRole="button"
              accessibilityLabel="Share this forecast">
              <Icon name="square.and.arrow.up" size={16} />
              <ThemedText type="smallBold" themeColor="accent">
                Share
              </ThemedText>
            </Pressable>
            )}
            {/* 2026-12-09 user: no second lock; the plan row shows only where no activity teaser does (non-surf spot on Surfing). */}
            {isPro || !showLocal || !(activityId === 'surfing' && noSurf) ? null : (
              <Pressable onPress={openPaywall} style={styles.localLink} accessibilityRole="button" accessibilityLabel={`Upgrade to ${PlanName}`}>
                <Icon name="star.circle.fill" size={15} color={Colors.dark.maybe} />
                <ThemedText type="small" themeColor="textSecondary" style={{ flex: 1 }}>
                  Plan like a local: the 0-100 score, 14 days, bite times, every alert
                </ThemedText>
                <Icon name="chevron.right" size={12} />
              </Pressable>
            )}
          </Card>

          <LightningBanner spot={spot} onRadar={() => router.navigate({ pathname: '/radar', params: { show: 'radar', at: String(Date.now()) } })} />
          <SafetyAlerts
            hours={forecast.hours.slice(index)}
            activityId={activityId}
            tropical={tropical}
            utcOffset={forecast.utcOffset}
            onTracker={() => router.navigate({ pathname: '/radar', params: { show: 'tropics', at: String(Date.now()) } })}
          />
          <ConditionsGrid hour={hour} spot={spot} units={units} today={days[0]} onMoonCalendar={() => setCalOpen(true)} />
          <BuoyCard spot={spot} water={water} units={units} />
          <TideCard forecast={forecast} units={units} stationName={forecast.tideStation?.name ?? spot.tideStation.name} now={now} />

          {noSurf ? null : (
          <>
          <ThemedText type="smallBold">{limits.hourlyHours > 96 ? `Next ${Math.round(limits.hourlyHours / 24)} days, hour by hour` : `Next ${limits.hourlyHours} hours`}</ThemedText>
          <HourlyStrip
            hours={forecast.hours.slice(index, index + limits.hourlyHours)}
            activity={activity}
            spot={spot}
            units={units}
            utcOffset={forecast.utcOffset}
            now={now}
            selected={sel}
            onSelect={(i) => {
              setSel(i);
              setHourCard(true);
            }}
          />
          {limits.score && hourCard && forecast.hours[index + sel] ? (
            <HourDetailCard
              hour={forecast.hours[index + sel]}
              activity={activity}
              spot={spot}
              tides={forecast.tides}
              units={units}
              utcOffset={forecast.utcOffset}
              now={now}
              onClose={() => setHourCard(false)}
            />
          ) : null}
          {limits.score && activityId === 'surfing' ? (
            <SwellStrip forecast={forecast} from={index} hoursAhead={limits.hourlyHours} spot={spot} units={units} now={now} />
          ) : null}
          {isPro || !showLocal ? null : <UnlockRow text={`See ${Math.round(LocalLimits.hourlyHours / 24)} days hour by hour with ${PlanName}`} />}
          </>
          )}

          <ForecastCharts
            hours={forecast.hours.slice(index, index + limits.hourlyHours)}
            units={units}
            utcOffset={forecast.utcOffset}
            now={now}
            inshore={water === 'inshore'}
            tides={forecast.tides}
            sel={sel}
            onSel={setSel}
            onMoonCalendar={{ open: () => setCalOpen(true), label: limits.score ? 'Moon calendar: the next 12 months' : 'Moon calendar: the next 30 days' }}
          />

          {noSurf ? null : (
          <>
          <ThemedText type="smallBold">
            {days.length}-day forecast for {activity.name.toLowerCase()}
            <ThemedText type="small" themeColor="textSecondary">
              {'  '}Tap a day for hour by hour
            </ThemedText>
          </ThemedText>
          <DailyForecast
            days={days}
            units={units}
            utcOffset={forecast.utcOffset}
            now={now}
            activity={activityId}
            water={water}
            forecast={forecast}
            spot={spot}
            activityInfo={activity}
            hourlyDays={limits.hourlyDays}
            onLocked={showLocal ? openPaywall : undefined}
            open={dayOpen}
            onOpen={setDayOpen}
            yesterday={limits.score ? yesterday : null}
          />
          {days.some((d) => d.outlook) ? (
            <ThemedText type="small" themeColor="textSecondary">
              Outlook days are too far out to rate. They show the wind, rain and temperature trend.
            </ThemedText>
          ) : null}
          {isPro || !showLocal ? null : (
            <LocalPitch
              lockedDays={Array.from({ length: LocalLimits.forecastDays - FreeLimits.forecastDays }, (_, k) => (days[days.length - 1]?.time ?? now) + (k + 1) * 86400000)}
              utcOffset={forecast.utcOffset}
              now={now}
            />
          )}
          </>
          )}

            <MoonCalendar
              visible={calOpen}
              onClose={() => setCalOpen(false)}
              spot={spot}
              forecast={forecast}
              days={showLocal ? days : days.slice(0, limits.hourlyDays)}
              units={units}
              now={now}
              onOpenDay={(i) => (i < limits.hourlyDays ? setDayOpen(i) : openPaywall())}
              freeDays={limits.score ? undefined : 30}
              onLocked={() => {
                setCalOpen(false);
                setTimeout(openPaywall, 450);
              }}
            />
          <ThemedText type="small" themeColor="textSecondary" style={styles.updated}>
            Updated {clock(forecast.fetchedAt, forecast.utcOffset)}. Data from Open-Meteo and NOAA.
          </ThemedText>
        </>
      ) : null}

      <WebsiteButton />
      <MerchBanner />
      <Disclaimer />
    </Screen>
  );
}

const styles = StyleSheet.create({
  nowLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  verdictSide: { alignItems: 'center', gap: 6 },
  rainWarn: {
    alignSelf: 'stretch',
    borderLeftWidth: 4,
    borderLeftColor: Colors.dark.noGo,
    backgroundColor: 'rgba(240, 96, 93, 0.14)',
    borderTopRightRadius: 8,
    borderBottomRightRadius: 8,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  rainWarnText: { fontWeight: '600', fontSize: 15, lineHeight: 21 },
  todayTag: { letterSpacing: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingTop: Spacing.three,
  },
  logo: { width: 156, height: 52 },
  spotGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexShrink: 1,
  },
  spotButton: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.dark.backgroundElement,
    borderWidth: 1.5,
    borderColor: Colors.dark.accent,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 56,
    borderRadius: 14,
  },
  spotName: { fontSize: 18, lineHeight: 22, fontWeight: 700 },
  changeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  verdictRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two, alignSelf: 'stretch' },
  townName: { fontSize: 30, lineHeight: 36, fontWeight: 700 },
  townCol: { flexShrink: 1, gap: 2 },
  hiLoRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  hiLoText: { fontSize: 20, lineHeight: 26, fontWeight: 700, color: Colors.dark.text },
  hiLoKey: { color: Colors.dark.textSecondary, fontWeight: 600 },
  center: {
    alignItems: 'center',
    paddingVertical: Spacing.five,
    gap: Spacing.three,
  },
  retry: {
    backgroundColor: Colors.dark.accent,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
  },
  verdictCard: { alignItems: 'flex-start', gap: Spacing.two, overflow: 'hidden' },
  nextBest: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  localLink: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 2 },
  updated: { textAlign: 'center' },
  share: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.dark.accent,
  },
});
