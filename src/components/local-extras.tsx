import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { PurchasesPackage } from 'react-native-purchases';

import { ThemedText } from '@/components/themed-text';
import { Card, Icon, VerdictColor } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import type { Activity } from '@/data/activities';
import type { Spot } from '@/data/spots';
import type { Forecast, HourForecast, TideEvent } from '@/lib/forecast';
import { clock, compass, dayLabel, height, windSpeed, type Units } from '@/lib/format';
import { surfReadFor, tideAt } from '@/lib/local-insights';
import { fetchPlans, PlanName, PlanPrices } from '@/lib/pro';
import { WindStateLabel, type WindStateKey } from '@/lib/surf';
import { rateHour, VerdictLabel } from '@/lib/verdict';
import { usePro } from '@/state/pro';

const C = Colors.dark;

/** Wind state colors, green offshore to grey onshore (surf-forecast style). */
export const WindStateColor: Record<WindStateKey, string> = {
  glassy: '#3FD0B4',
  off: C.go,
  crossOff: '#8CCB7E',
  cross: '#B7B98A',
  crossOn: '#9AA4A8',
  on: '#6F7B82',
};

export function WindStateChip({ state }: { state: WindStateKey }) {
  return (
    <View style={[styles.chip, { backgroundColor: WindStateColor[state] }]}>
      <ThemedText type="smallBold" style={styles.chipText}>
        {WindStateLabel[state]}
      </ThemedText>
    </View>
  );
}

/**
 * Saltcast Local, Today tab: the hour picked on the 7-day strip opens this card (user, 2026-12-10): gusts, swell
 * period and heading, the tide at that hour, rain and lightning, why that score, and for surfing the wind state
 * and set read.
 */
export function HourDetailCard({
  hour,
  activity,
  spot,
  tides,
  units,
  utcOffset,
  now,
  onClose,
}: {
  hour: HourForecast;
  activity: Activity;
  spot: Spot;
  tides: TideEvent[];
  units: Units;
  utcOffset: number;
  now: number;
  onClose: () => void;
}) {
  const r = rateHour(hour, activity, spot);
  const tide = tideAt(tides, hour.time);
  const surf = activity.id === 'surfing' ? surfReadFor(hour, spot, tides) : null;
  const storm = hour.weatherCode != null && hour.weatherCode >= 95;
  const rows: [string, string][] = [
    ['Wind', `${windSpeed(hour.wind, units)} ${compass(hour.windDir)}, gusts ${windSpeed(hour.gusts, units)}`],
    [
      'Swell',
      hour.swellHeight != null
        ? `${height(hour.swellHeight, units)}${hour.swellPeriod != null ? ` at ${Math.round(hour.swellPeriod)} s` : ''}${hour.swellDir != null ? ` from the ${compass(hour.swellDir)}` : ''}`
        : 'No ocean swell here',
    ],
    ['Seas', `${height(hour.waveHeight, units)}${hour.wavePeriod != null ? ` at ${Math.round(hour.wavePeriod)} s` : ''}`],
    ['Tide', tide ? `${height(tide.height, units)} and ${tide.rising ? 'rising' : 'falling'}, ${tide.next.type} ${clock(tide.next.time, utcOffset)}` : 'Not available'],
    ['Rain', `${hour.precipChance != null ? `${hour.precipChance}% chance` : 'No rain data'}${storm ? ', thunderstorms possible' : ', no lightning expected'}`],
  ];
  return (
    <Card style={styles.card}>
      <View style={styles.headRow}>
        <ThemedText type="smallBold" style={{ flex: 1 }}>
          {dayLabel(hour.time, utcOffset, now)} {clock(hour.time, utcOffset)}
        </ThemedText>
        <ThemedText type="smallBold" style={{ color: VerdictColor[r.verdict] }}>
          {VerdictLabel[r.verdict]} {r.shown}
        </ThemedText>
        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close hour details">
          <Icon name="xmark.circle.fill" size={20} color={C.textSecondary} />
        </Pressable>
      </View>
      {surf ? (
        <View style={styles.surfRow}>
          {surf.state ? <WindStateChip state={surf.state} /> : null}
          <ThemedText type="small" style={{ flex: 1 }}>
            {surf.line}
            {surf.energy ? ` · ${surf.energy.kj} kJ (${surf.energy.word})` : ''}
          </ThemedText>
        </View>
      ) : null}
      {rows.map(([k, v]) => (
        <View key={k} style={styles.row}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.key}>
            {k}
          </ThemedText>
          <ThemedText type="small" style={{ flex: 1 }}>
            {v}
          </ThemedText>
        </View>
      ))}
      <ThemedText type="small" themeColor="textSecondary">
        <ThemedText type="smallBold">Why {r.shown}: </ThemedText>
        {r.reasons.length ? r.reasons.join(' · ') : 'Everything lines up this hour.'}
      </ThemedText>
    </Card>
  );
}

/**
 * Saltcast Local, Surfing: swell by time block for the week (6am, 9am, noon, 3pm, 6pm), colored by size, with the
 * swell heading, period and wind state. A strip of blocks, not a geographic map.
 */
export function SwellStrip({
  forecast,
  from,
  hoursAhead,
  spot,
  units,
  now,
}: {
  forecast: Forecast;
  from: number;
  hoursAhead: number;
  spot: Spot;
  units: Units;
  now: number;
}) {
  const off = forecast.utcOffset;
  const hours = forecast.hours.slice(from, from + hoursAhead).filter((h) => {
    const hr = new Date(h.time + off * 1000).getUTCHours();
    return [6, 9, 12, 15, 18].includes(hr);
  });
  if (!hours.length) return null;
  const color = (ft: number) => (ft < 1.2 ? '#41606B' : ft < 2 ? '#2F8C9E' : ft < 3 ? '#2BB3A3' : ft < 4.5 ? '#5CCB6A' : ft < 6 ? '#E2C043' : ft < 8 ? '#F08A3C' : '#F0605D');
  return (
    <View style={{ gap: Spacing.one }}>
      <ThemedText type="smallBold">
        Swell by time of day
        <ThemedText type="small" themeColor="textSecondary">
          {'  '}color = surf size, arrow = swell heading, chip = wind
        </ThemedText>
      </ThemedText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {hours.map((h, i) => {
          const size = Math.max(h.waveHeight ?? 0, h.swellHeight ?? 0);
          const read = surfReadFor(h, spot, forecast.tides);
          const newDay = i === 0 || new Date(h.time + off * 1000).getUTCHours() === 6;
          return (
            <View key={h.time} style={[styles.block, { backgroundColor: color(size) }, newDay && i > 0 && { marginLeft: 8 }]}>
              <ThemedText type="small" numberOfLines={1} style={styles.blockDay}>
                {newDay ? dayLabel(h.time, off, now) : ' '}
              </ThemedText>
              <ThemedText type="small" style={styles.blockText}>
                {clock(h.time, off)}
              </ThemedText>
              <ThemedText style={styles.blockBig}>{height(size, units)}</ThemedText>
              {h.swellDir != null ? (
                <View style={{ transform: [{ rotate: `${(h.swellDir + 180) % 360}deg` }] }}>
                  <Icon name="location.north.fill" size={12} color="#0B1F26" />
                </View>
              ) : null}
              <ThemedText type="small" style={styles.blockText}>
                {h.swellPeriod != null ? `${Math.round(h.swellPeriod)} s` : '–'}
              </ThemedText>
              {read?.state ? (
                <ThemedText type="small" numberOfLines={1} style={styles.blockState}>
                  {WindStateLabel[read.state]}
                </ThemedText>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Plan prices: the App Store's once sales open, the planned ones (plan doc) before that. */
export function usePlanPrices() {
  const { salesOpen } = usePro();
  const [p, setP] = useState<{ month: string; year: string; save: number }>(() => ({
    month: `$${PlanPrices.month.toFixed(2)}`,
    year: `$${PlanPrices.year.toFixed(2)}`,
    save: Math.round((1 - PlanPrices.year / (PlanPrices.month * 12)) * 100),
  }));
  useEffect(() => {
    if (!salesOpen) return;
    fetchPlans()
      .then((plans: PurchasesPackage[]) => {
        const m = plans.find((x) => x.packageType === 'MONTHLY')?.product;
        const y = plans.find((x) => x.packageType === 'ANNUAL')?.product;
        if (m && y && m.price > 0) setP({ month: m.priceString, year: y.priceString, save: Math.round((1 - y.price / (m.price * 12)) * 100) });
      })
      .catch(() => {});
  }, [salesOpen]);
  return p;
}

/**
 * Free plan: the pitch right under the 5-day forecast, beside the days it doesn't show (user, 2026-12-10),
 * with both prices and the annual saving.
 */
export function LocalPitch({ lockedDays, utcOffset, now }: { lockedDays: number[]; utcOffset: number; now: number }) {
  const { openPaywall } = usePro();
  const price = usePlanPrices();
  return (
    <Pressable onPress={openPaywall} accessibilityRole="button" style={({ pressed }) => [styles.pitch, pressed && { opacity: 0.8 }]}>
      <View style={styles.lockedDays}>
        {lockedDays.slice(0, 9).map((t) => (
          <View key={t} style={styles.lockedDay}>
            <Icon name="lock.fill" size={10} color={C.maybe} />
            <ThemedText type="small" themeColor="textSecondary">
              {dayLabel(t, utcOffset, now).slice(0, 3)}
            </ThemedText>
          </View>
        ))}
      </View>
      <ThemedText type="smallBold">See all 14 days, the 0-100 score and hour by hour for the week with {PlanName}.</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {price.month} a month, or {price.year} a year{price.save > 0 ? ` (save ${price.save}%)` : ''}.
      </ThemedText>
      <View style={styles.pitchBtn}>
        <ThemedText type="smallBold" style={{ color: C.background }}>
          See {PlanName}
        </ThemedText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: 6 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  row: { flexDirection: 'row', gap: Spacing.two },
  key: { width: 48 },
  surfRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  chip: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  chipText: { color: '#0B1F26', fontSize: 12 },
  block: { width: 64, borderRadius: 10, paddingVertical: 6, alignItems: 'center', gap: 2 },
  blockDay: { color: '#0B1F26', fontWeight: 700, fontSize: 11 },
  blockText: { color: '#0B1F26', fontSize: 12 },
  blockBig: { color: '#0B1F26', fontWeight: 800, fontSize: 15, lineHeight: 19 },
  blockState: { color: '#0B1F26', fontSize: 10, fontWeight: 700 },
  pitch: { gap: 6, padding: Spacing.three, borderRadius: 16, borderWidth: 1, borderColor: C.maybe, backgroundColor: C.backgroundElement },
  lockedDays: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  lockedDay: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: C.backgroundSelected },
  pitchBtn: { alignSelf: 'flex-start', marginTop: 4, backgroundColor: C.maybe, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
});
