import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { DayDetail } from '@/components/day-detail';
import { dayKind, SkyIcon } from '@/components/sky-icon';
import { Card, Icon, ScoreTag, TwoColumnGrid, VerdictColor, VerdictPill } from '@/components/ui';
import { usePro } from '@/state/pro';
import { moonInfo } from '@/lib/moon';
import { Colors, Spacing } from '@/constants/theme';
import type { Activity, ActivityId } from '@/data/activities';
import type { Spot } from '@/data/spots';
import type { DaySummary } from '@/lib/daily';
import { TrendText } from '@/components/trend-text';
import type { Forecast, HourForecast, TideEvent, Water } from '@/lib/forecast';
import { clock, compass, dayLabel, height, highLow, hourSky, hourSymbol, temperature, weatherSymbol, weatherText, windSpeed, type Units } from '@/lib/format';
import { rateHour, VerdictLabel, windRelation } from '@/lib/verdict';
import { explainDays } from '@/lib/why';
import type { Yesterday } from '@/lib/local-insights';
import { windState, WindStateLabel } from '@/lib/surf';
import { WindStateColor } from '@/components/local-extras';

const C = Colors.dark;

function Stat({
  icon,
  label,
  value,
  detail,
  action,
}: {
  icon: React.ComponentProps<typeof Icon>['name'];
  label: string;
  value: string;
  detail?: string;
  /** A small link under the tile, like "Wind map". */
  action?: { label: string; onPress: () => void };
}) {
  return (
    <Card style={styles.stat}>
      <View style={styles.statLabel}>
        <Icon name={icon} size={16} />
        <ThemedText type="small" themeColor="textSecondary">
          {label}
        </ThemedText>
      </View>
      <ThemedText style={styles.statValue}>{value}</ThemedText>
      {detail ? (
        <ThemedText type="small" themeColor="textSecondary">
          {detail}
        </ThemedText>
      ) : null}
      {action ? (
        <Pressable onPress={action.onPress} hitSlop={8} accessibilityRole="button" style={styles.statAction}>
          <ThemedText type="smallBold" style={{ color: C.accent }}>
            {action.label} ›
          </ThemedText>
        </Pressable>
      ) : null}
    </Card>
  );
}

/** An arrow pointing the way the wind blows. Wind direction says where it comes from, so add 180°. */
function WindArrow({ deg, size }: { deg: number; size: number }) {
  return (
    <View style={{ transform: [{ rotate: `${(deg + 180) % 360}deg` }] }}>
      <Icon name="location.north.fill" size={size} color={C.textSecondary} />
    </View>
  );
}

function MoonStat({ time, onCalendar }: { time: number; onCalendar?: () => void }) {
  const m = moonInfo(time);
  return (
    <Stat
      icon={m.symbol}
      label="Moon"
      value={`${m.pct}% lit`}
      detail={`${m.name}. ${m.next}`}
      action={onCalendar ? { label: 'Moon calendar', onPress: onCalendar } : undefined}
    />
  );
}

export function ConditionsGrid({
  hour,
  spot,
  units,
  onMoonCalendar,
  today,
}: {
  hour: HourForecast;
  spot: Spot;
  units: Units;
  onMoonCalendar?: () => void;
  /** Today's air temperature high and low (free for everyone, user 2026-12-11). */
  today?: { high: number | null; low: number | null };
}) {
  const hl = today ? highLow(today.high, today.low, units) : '';
  const relation = hour.windDir != null ? windRelation(hour.windDir, spot.facing) : null;
  return (
    <TwoColumnGrid>
      <Stat
        icon="wind"
        label="Wind"
        value={`${windSpeed(hour.wind, units)} ${compass(hour.windDir)}`}
        detail={`Gusts ${windSpeed(hour.gusts, units)}${relation ? `, ${relation}` : ''}`}
        action={{
          label: 'Wind map',
          onPress: () => router.navigate({ pathname: '/radar', params: { show: 'wind', at: String(Date.now()) } }),
        }}
      />
      <Stat
        icon="water.waves"
        label="Seas"
        value={height(hour.waveHeight, units)}
        detail={hour.wavePeriod != null ? `${Math.round(hour.wavePeriod)} s period` : undefined}
      />
      <Stat
        icon="water.waves.and.arrow.up"
        label="Swell"
        value={`${height(hour.swellHeight, units)} ${compass(hour.swellDir)}`}
        detail={hour.swellPeriod != null ? `${Math.round(hour.swellPeriod)} s period` : undefined}
      />
      <Stat icon="thermometer.medium" label="Water" value={temperature(hour.waterTemp, units)} />
      <Stat
        icon={hourSymbol(hour)}
        label="Weather"
        value={temperature(hour.airTemp, units)}
        detail={`${hl ? `${hl}\n` : ''}${hourSky(hour) || weatherText(hour.weatherCode, hour.isDay)}${hour.precipChance != null ? `, ${hour.precipChance}% rain` : ''}`}
      />
      <MoonStat time={hour.time} onCalendar={onMoonCalendar} />
    </TwoColumnGrid>
  );
}

export function TideCard({
  forecast,
  units,
  stationName,
  now,
}: {
  forecast: Forecast;
  units: Units;
  stationName: string;
  now: number;
}) {
  const upcoming = forecast.tides.filter((t) => t.time > now).slice(0, 4);
  const next = upcoming[0];
  // Height right now: half-cosine between the last and next NOAA high/low (same as the website's Tide now card).
  const last = [...forecast.tides].reverse().find((t) => t.time <= now);
  const level =
    last && next
      ? (last.height + next.height) / 2 + ((last.height - next.height) / 2) * Math.cos((Math.PI * (now - last.time)) / (next.time - last.time))
      : undefined;

  return (
    <Card>
      <View style={styles.statLabel}>
        <Icon name="arrow.up.and.down" size={16} />
        <ThemedText type="small" themeColor="textSecondary">
          Tide now · NOAA {stationName}
        </ThemedText>
      </View>
      {forecast.tidesError || !next ? (
        <ThemedText themeColor="textSecondary">Tide predictions aren&apos;t available right now.</ThemedText>
      ) : (
        <>
          <ThemedText style={styles.statValue}>
            {level != null ? `${height(level, units)} and ` : ''}
            {next.type === 'high' ? 'rising' : 'falling'}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Next {next.type} tide {clock(next.time, forecast.utcOffset)}. NOAA predictions, heights above MLLW (average lowest tide).
          </ThemedText>
          {upcoming.map((t: TideEvent) => (
            <View key={t.time} style={styles.tideRow}>
              <ThemedText type="smallBold" style={styles.tideType}>
                {t.type === 'high' ? 'High' : 'Low'}
              </ThemedText>
              <ThemedText type="small" style={{ flex: 1 }}>
                {dayLabel(t.time, forecast.utcOffset, now)} {clock(t.time, forecast.utcOffset)}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {height(t.height, units)}
              </ThemedText>
            </View>
          ))}
        </>
      )}
    </Card>
  );
}

export function HourlyStrip({
  hours,
  activity,
  spot,
  units,
  utcOffset,
  now,
  selected,
  onSelect,
}: {
  hours: HourForecast[];
  activity: Activity;
  spot: Spot;
  units: Units;
  utcOffset: number;
  now: number;
  selected?: number;
  onSelect?: (i: number) => void;
}) {
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const width = useRef(0);
  // Saltcast Local: each hour's 0-100 score in place of the rating dot.
  const showScore = usePro().limits.score;
  // Keep the picked hour in view when it is moved from the charts.
  useEffect(() => {
    if (selected == null) return;
    const x = Math.max(0, selected * (HourCell + Spacing.two) - (width.current - HourCell) / 2);
    scroller.current?.scrollTo({ x, animated: true });
  }, [selected]);
  return (
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.hourly}
      onLayout={(e) => (width.current = e.nativeEvent.layout.width)}>
      {hours.map((h, i) => {
        const r = rateHour(h, activity, spot);
        // Day name and date at each midnight, e.g. "Sat 13" (user, 2026-12-11).
        const local = new Date(h.time + utcOffset * 1000);
        const day =
          i === 0
            ? 'Now'
            : clock(h.time, utcOffset) === '12am'
              ? `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][local.getUTCDay()]} ${local.getUTCDate()}`
              : ' ';
        const on = selected === i;
        return (
          <Pressable
            key={h.time}
            onPress={() => onSelect?.(i)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${dayLabel(h.time, utcOffset, now)} ${clock(h.time, utcOffset)}: ${VerdictLabel[r.verdict]}, wind ${windSpeed(h.wind, units)}, seas ${height(h.waveHeight, units)}`}
            style={[styles.hour, on && styles.hourOn]}>
            <ThemedText type="small" numberOfLines={1} style={{ color: C.accent, fontWeight: 700 }}>
              {day}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {clock(h.time, utcOffset)}
            </ThemedText>
            {showScore ? (
              <ThemedText type="smallBold" style={{ color: VerdictColor[r.verdict], fontVariant: ['tabular-nums'] }}>
                {r.shown}
              </ThemedText>
            ) : (
              <View style={[styles.dot, { backgroundColor: VerdictColor[r.verdict] }]} />
            )}
            <Icon name={hourSymbol(h)} size={20} color={C.text} />
            <ThemedText type="small" themeColor="textSecondary">
              {hourSky(h, true)}
            </ThemedText>
            <ThemedText type="smallBold">{windSpeed(h.wind, units)}</ThemedText>
            <View style={styles.rain}>
              {h.windDir != null ? <WindArrow deg={h.windDir} size={10} /> : null}
              <ThemedText type="small" themeColor="textSecondary">
                {compass(h.windDir)}
              </ThemedText>
            </View>
            {/* Saltcast Local surfing: wind state for the hour, green offshore to grey onshore. */}
            {showScore && activity.id === 'surfing' ? (() => {
              const st = windState(h.wind, h.windDir, spot.facing);
              return st ? (
                <View style={[styles.state, { backgroundColor: WindStateColor[st] }]}>
                  <ThemedText type="small" numberOfLines={1} style={styles.stateText}>
                    {WindStateLabel[st]}
                  </ThemedText>
                </View>
              ) : null;
            })() : null}
            <ThemedText type="small" themeColor="textSecondary">
              {height(h.waveHeight, units)}
            </ThemedText>
            <View style={styles.rain}>
              <Icon name="drop.fill" size={10} color={C.accent} />
              <ThemedText type="small" style={{ color: C.accent }}>
                {h.precipChance != null ? `${h.precipChance}%` : '--'}
              </ThemedText>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function DailyForecast({
  days,
  units,
  utcOffset,
  now,
  activity,
  water,
  forecast,
  spot,
  activityInfo,
  hourlyDays = Infinity,
  onLocked,
  open: openProp,
  onOpen,
  yesterday,
}: {
  days: DaySummary[];
  units: Units;
  utcOffset: number;
  now: number;
  activity: ActivityId;
  water: Water;
  /** With these, tapping a day opens its hour-by-hour details. */
  forecast?: Forecast;
  spot?: Spot;
  activityInfo?: Activity;
  /** Days (from today) whose hour-by-hour details open; later ones show a lock and call onLocked (free plan). */
  hourlyDays?: number;
  onLocked?: () => void;
  /** Optional: the open day, controlled from outside (the moon calendar opens a day). */
  open?: number | null;
  onOpen?: (i: number | null) => void;
  yesterday?: Yesterday | null;
}) {
  const whys = explainDays(days, activity, units, water, utcOffset, now);
  const { limits, openPaywall } = usePro();
  const [ownOpen, setOwnOpen] = useState<number | null>(null);
  const open = openProp !== undefined ? openProp : ownOpen;
  const setOpen = onOpen ?? setOwnOpen;
  const tappable = !!(forecast && spot && activityInfo);
  // Outlook days (11 to 14) have no rating, so no hour-by-hour details; they're always at the end.
  const firstOutlook = days.findIndex((d) => d.outlook);
  const rated = firstOutlook < 0 ? days.length : firstOutlook;
  const openable = Math.min(rated, hourlyDays);
  return (
    <Card style={styles.daily}>
      {days.map((d, i) => {
        const wind =
          d.windMin != null && d.windMax != null && Math.round(d.windMin) !== Math.round(d.windMax)
            ? `${windSpeed(d.windMin, units).split(' ')[0]} to ${windSpeed(d.windMax, units)}`
            : windSpeed(d.windMax, units);
        const why = d.outlook ? undefined : whys[i];
        const locked = tappable && i < rated && i >= openable && !!onLocked;
        const canOpen = tappable && i < openable;
        return (
          <Pressable
            key={d.time}
            disabled={!canOpen && !locked}
            onPress={() => (canOpen ? setOpen(i) : onLocked?.())}
            accessibilityRole={canOpen || locked ? 'button' : undefined}
            accessibilityHint={canOpen ? 'Opens hour-by-hour details for this day' : locked ? 'Hour by hour for this day comes with Saltcast Local' : undefined}
            style={({ pressed }) => [styles.dayBlock, i > 0 && styles.dayDivider, pressed && styles.dayPressed]}>
            <View style={styles.dayRow}>
              <View style={styles.dayName}>
                <ThemedText type="smallBold">{dayLabel(d.time, utcOffset, now, { tomorrow: false })}</ThemedText>
                {/* The date under the day name (user, 2026-12-11), e.g. "Dec 12". */}
                <ThemedText type="small" themeColor="textSecondary">
                  {new Date(d.time + utcOffset * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}
                </ThemedText>
                {dayKind(d) ? (
                  <SkyIcon kind={dayKind(d)} size={26} />
                ) : (
                  <Icon name={weatherSymbol(d.weatherCode, true)} size={22} color={C.text} />
                )}
                <ThemedText type="small" themeColor="textSecondary">
                  {weatherText(d.weatherCode)}
                </ThemedText>
              </View>
              <View style={styles.dayMiddle}>
                {d.outlook ? (
                  <ThemedText type="smallBold" themeColor="textSecondary">
                    Outlook
                  </ThemedText>
                ) : d.trend ? (
                  <View style={styles.dayVerdict}>
                    <VerdictPill verdict={d.trend[0].verdict} />
                    <TrendText steps={d.trend} utcOffset={utcOffset} afterPill />
                  </View>
                ) : d.verdict ? (
                  <View style={styles.dayVerdict}>
                    <VerdictPill verdict={d.verdict} />
                    <ScoreTag verdict={d.verdict} score={d.score} show={limits.score} onLocked={openPaywall} />
                    {d.window ? (
                      <ThemedText type="smallBold" style={[styles.noWrap, { color: VerdictColor[d.window.verdict] }]}>
                        {VerdictLabel[d.window.verdict]} {clock(d.window.start, utcOffset)} to {clock(d.window.end, utcOffset)}
                      </ThemedText>
                    ) : d.best && d.verdict !== 'nogo' ? (
                      <ThemedText type="small" themeColor="textSecondary">
                        best {clock(d.best.hour.time, utcOffset)}
                      </ThemedText>
                    ) : null}
                  </View>
                ) : (
                  <ThemedText type="small" themeColor="textSecondary">
                    After dark
                  </ThemedText>
                )}
                <View style={styles.rain}>
                  {d.windDir != null ? <WindArrow deg={d.windDir} size={11} /> : null}
                  <ThemedText type="small" themeColor="textSecondary">
                    Wind {compass(d.windDir)} {wind}
                  </ThemedText>
                </View>
                {d.outlook && d.waveMax == null ? null : (
                  <ThemedText type="small" themeColor="textSecondary">
                    Seas to {height(d.waveMax, units)}
                  </ThemedText>
                )}
                <View style={styles.rain}>
                  <Icon name="drop.fill" size={11} color={C.accent} />
                  <ThemedText type="small" style={{ color: C.accent }}>
                    {d.precipChance != null ? `${d.precipChance}% chance of rain` : 'Rain chance unavailable'}
                  </ThemedText>
                </View>
              </View>
              <View style={styles.dayTemps}>
                <ThemedText type="smallBold">{temperature(d.high, units)}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {temperature(d.low, units)}
                </ThemedText>
              </View>
            </View>
            {why ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.dayWhy}>
                {why.lead ? <ThemedText type="smallBold">{why.lead} </ThemedText> : null}
                {why.text}
                {canOpen ? <ThemedText type="smallBold" style={{ color: C.accent }}> Details ›</ThemedText> : null}
                {locked ? <ThemedText type="smallBold" style={{ color: C.maybe }}> Hour by hour with Local ›</ThemedText> : null}
              </ThemedText>
            ) : canOpen ? (
              <ThemedText type="smallBold" style={{ color: C.accent }}>
                Details ›
              </ThemedText>
            ) : locked ? (
              <ThemedText type="smallBold" style={{ color: C.maybe }}>
                Hour by hour with Local ›
              </ThemedText>
            ) : null}
          </Pressable>
        );
      })}
      {tappable ? (
        <DayDetail
          index={open}
          days={days.slice(0, openable)}
          whys={whys.slice(0, openable)}
          forecast={forecast!}
          spot={spot!}
          activity={activityInfo!}
          units={units}
          water={water}
          now={now}
          onChange={setOpen}
          onClose={() => setOpen(null)}
          yesterday={yesterday}
        />
      ) : null}
    </Card>
  );
}

const HourCell = 80;

const styles = StyleSheet.create({
  statAction: { marginTop: 6, alignSelf: 'flex-start', minHeight: 24, justifyContent: 'center' },
  stat: { flex: 1, gap: Spacing.one },
  statLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statValue: { fontSize: 20, lineHeight: 26, fontWeight: 700 },
  tideRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  tideType: { width: 40 },
  hourly: { gap: Spacing.two },
  hour: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: Spacing.two,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: C.backgroundElement,
    width: HourCell,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  hourOn: { borderColor: C.accent, backgroundColor: C.backgroundSelected },
  dot: { width: 12, height: 12, borderRadius: 6 },
  state: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, maxWidth: HourCell - 12 },
  stateText: { color: '#0B1F26', fontSize: 10, lineHeight: 14, fontWeight: 700 },
  rain: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  daily: { paddingVertical: Spacing.one, gap: 0 },
  dayBlock: { paddingVertical: 10, gap: 6 },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  dayWhy: { lineHeight: 19 },
  dayPressed: { backgroundColor: C.backgroundSelected },
  dayDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border },
  dayName: { width: 88, gap: 4 },
  dayMiddle: { flex: 1, gap: 4 },
  dayVerdict: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.one, columnGap: Spacing.two },
  noWrap: { flexShrink: 0 },
  dayTemps: { alignItems: 'flex-end', gap: 2 },
});
