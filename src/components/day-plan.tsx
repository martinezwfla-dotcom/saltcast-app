import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { WindStateChip } from '@/components/local-extras';
import { ThemedText } from '@/components/themed-text';
import { Card, VerdictColor } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { Activities, type Activity } from '@/data/activities';
import { isSurfSpot, type Spot } from '@/data/spots';
import { solunar, sunTimes } from '@/lib/astro';
import { summarizeDays, type DaySummary } from '@/lib/daily';
import type { Forecast, Water } from '@/lib/forecast';
import { clock, windSpeed, height, type Units } from '@/lib/format';
import { confidence, dayKey, surfReadFor, type Yesterday } from '@/lib/local-insights';
import { moonInfo } from '@/lib/moon';
import { nearbyDay } from '@/lib/nearby-days';
import { tideFishing } from '@/lib/tide-fishing';
import { rateHour, verdictRank, VerdictLabel } from '@/lib/verdict';

const C = Colors.dark;
const Hour = 3600000;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 4 }}>
      <ThemedText type="smallBold" style={{ color: C.accent, letterSpacing: 0.5 }}>
        {title.toUpperCase()}
      </ThemedText>
      {children}
    </View>
  );
}

/**
 * Saltcast Local "Plan the day" box on the day page (user, 2026-12-10): best window with an hourly rating bar,
 * bite times with the moon and tide direction, the surf read, forecast confidence and what changed since
 * yesterday, a better spot nearby, and how the other activities rate that day.
 */
export function DayPlan({
  d,
  dayIndex,
  forecast,
  spot,
  activity,
  water,
  units,
  now,
  yesterday,
}: {
  d: DaySummary;
  dayIndex: number;
  forecast: Forecast;
  spot: Spot;
  activity: Activity;
  water: Water;
  units: Units;
  now: number;
  yesterday?: Yesterday | null;
}) {
  const off = forecast.utcOffset;
  const dayStart = Math.floor((d.time + off * 1000) / 86400000) * 86400000 - off * 1000;
  const hours = forecast.hours.filter((h) => h.time >= dayStart && h.time < dayStart + 24 * Hour);
  const sun = sunTimes(dayStart, spot.lat, spot.lon);
  const light = hours.filter((h) => sun.rise != null && sun.set != null && h.time + Hour > sun.rise && h.time < sun.set);
  const bar = light.map((h) => ({ h, r: rateHour(h, activity, spot) }));

  // Bite times: moving-tide stretches in daylight (same as the Bite times card) plus solunar periods.
  const tideDay = useMemo(
    () => tideFishing(forecast, spot, now, 14).find((t) => dayKey(t.day, off) === dayKey(d.time, off)),
    [forecast, spot, now, d.time, off],
  );
  const bites = solunar(dayStart, spot.lat, spot.lon).filter((b) => sun.rise == null || sun.set == null || (b.end > sun.rise - Hour && b.start < sun.set + Hour));
  const moon = moonInfo(dayStart + 12 * Hour);

  // Surf read at the day's best hour.
  const surfHour = activity.id === 'surfing' ? (d.best?.hour ?? light[Math.floor(light.length / 2)]) : undefined;
  const surf = surfHour ? surfReadFor(surfHour, spot, forecast.tides) : null;

  // Yesterday's forecast for this day.
  const was = yesterday?.days[dayKey(d.time, off)];
  const changed = !!(was?.v && d.verdict && was.v !== d.verdict);
  const conf = confidence(dayIndex, changed);
  const windDiff = was?.wind != null && d.windMax != null ? Math.round(d.windMax - was.wind) : 0;
  const seasDiff = was?.seas != null && d.waveMax != null ? d.waveMax - was.seas : 0;
  const moved: string[] = [];
  if (Math.abs(windDiff) >= 3) moved.push(`wind ${windDiff > 0 ? 'up' : 'down'} ${Math.abs(windDiff)} kt`);
  if (Math.abs(seasDiff) >= 0.4) moved.push(`seas ${seasDiff > 0 ? 'up' : 'down'} ${Math.abs(seasDiff).toFixed(1)} ft`);

  // Other activities that day, on the same water.
  const others = useMemo(
    () =>
      Activities.filter((a) => a.id !== activity.id && (a.id !== 'surfing' || (water === 'near' && isSurfSpot(spot)))).map((a) => ({
        a,
        day: summarizeDays(forecast, a, spot, now, Math.max(dayIndex + 1, 1)).find((x) => dayKey(x.time, off) === dayKey(d.time, off)),
      })),
    [forecast, activity.id, water, spot, now, dayIndex, d.time, off],
  );

  // A better Saltcast spot nearby.
  type Better = { name: string; miles: number; v: DaySummary['verdict'] } | null | 'none';
  const lookKey = `${spot.id}|${water}|${activity.id}|${d.time}|${d.verdict}`;
  const [found, setFound] = useState<{ key: string; better: Better } | null>(null);
  useEffect(() => {
    let live = true;
    nearbyDay(spot, water, activity, off, d.time, now)
      .then((list) => {
        if (!live) return;
        const top = list
          .filter((x) => d.verdict && x.day.verdict && verdictRank(x.day.verdict) > verdictRank(d.verdict))
          .sort((a, b) => verdictRank(b.day.verdict!) - verdictRank(a.day.verdict!) || a.miles - b.miles)[0];
        setFound({ key: lookKey, better: top ? { name: top.spot.name, miles: Math.round(top.miles), v: top.day.verdict } : 'none' });
      })
      .catch(() => live && setFound({ key: lookKey, better: null }));
    return () => {
      live = false;
    };
  }, [spot, water, activity, off, d.time, d.verdict, now, lookKey]);
  const better: Better | 'loading' = found?.key === lookKey ? found.better : 'loading';

  return (
    <Card style={styles.card}>
      <ThemedText style={styles.title}>Plan the day</ThemedText>

      <Section title="Best window">
        <ThemedText type="small">
          {d.window
            ? `${VerdictLabel[d.window.verdict]} ${clock(d.window.start, off)} to ${clock(d.window.end, off)}`
            : d.best
              ? `Best hour ${clock(d.best.hour.time, off)} (${VerdictLabel[d.best.rating.verdict]})`
              : 'No daylight hours left today.'}
        </ThemedText>
        {bar.length ? (
          <>
            <View style={styles.bar}>
              {bar.map(({ h, r }) => (
                <View key={h.time} style={[styles.barCell, { backgroundColor: VerdictColor[r.verdict] }]} />
              ))}
            </View>
            <View style={styles.barLabels}>
              <ThemedText type="small" themeColor="textSecondary">
                {clock(bar[0].h.time, off)}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {clock(bar[bar.length - 1].h.time, off)}
              </ThemedText>
            </View>
          </>
        ) : null}
      </Section>

      <Section title="Bite times, moon and tide">
        <ThemedText type="small">
          {moon.name}, {moon.pct}% lit.
          {tideDay?.stretches.length
            ? ` ${tideDay.stretches.map((s) => `${s.direction} ${clock(s.start, off)} to ${clock(s.end, off)}${s.best ? ' (best bet)' : ''}`).join(' · ')}.`
            : ' No moving tide in daylight.'}
        </ThemedText>
        {bites.length ? (
          <ThemedText type="small" themeColor="textSecondary">
            Solunar: {bites.map((b) => `${b.kind.toLowerCase()} ${clock(b.start, off)} to ${clock(b.end, off)}`).join(' · ')}
          </ThemedText>
        ) : null}
      </Section>

      {surf ? (
        <Section title="Surf read">
          <View style={styles.surfRow}>
            {surf.state ? <WindStateChip state={surf.state} /> : null}
            <ThemedText type="small" style={{ flex: 1 }}>
              {surf.line}
              {surf.energy ? ` · ${surf.energy.kj} kJ (${surf.energy.word})` : ''}
              {surfHour ? ` · around ${clock(surfHour.time, off)}` : ''}
            </ThemedText>
          </View>
        </Section>
      ) : null}

      <Section title="Forecast confidence">
        <ThemedText type="small">
          <ThemedText type="smallBold">{conf}. </ThemedText>
          {was?.v
            ? changed
              ? `Changed since yesterday: was ${VerdictLabel[was.v]}, now ${VerdictLabel[d.verdict!]}${moved.length ? ` (${moved.join(', ')})` : ''}.`
              : `Same rating as yesterday's forecast${moved.length ? `, ${moved.join(', ')}` : ''}.`
            : dayIndex <= 1
              ? 'Close in, so the models agree well.'
              : 'Check back tomorrow to see if it holds.'}
        </ThemedText>
      </Section>

      <Section title="Better nearby">
        <ThemedText type="small">
          {better === 'loading'
            ? 'Checking nearby spots...'
            : better === 'none'
              ? `No nearby spot rates better for ${activity.name.toLowerCase()} this day.`
              : better
                ? `${better.name} looks ${VerdictLabel[better.v!]} (${better.miles} mi away).`
                : "Couldn't check nearby spots."}
        </ThemedText>
      </Section>

      <Section title="Other activities">
        <View style={styles.others}>
          {others.map(({ a, day }) =>
            day?.verdict ? (
              <View key={a.id} style={styles.other}>
                <View style={[styles.dot, { backgroundColor: VerdictColor[day.verdict] }]} />
                <ThemedText type="small">
                  {a.name} {VerdictLabel[day.verdict]}
                </ThemedText>
              </View>
            ) : null,
          )}
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          Wind {windSpeed(d.windMax, units)} at most, seas to {height(d.waveMax, units)}.
        </ThemedText>
      </Section>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.three, borderWidth: 1, borderColor: C.maybe },
  title: { fontSize: 17, lineHeight: 22, fontWeight: 700 },
  bar: { flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', gap: 1, marginTop: 4 },
  barCell: { flex: 1 },
  barLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  surfRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  others: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  other: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: C.backgroundSelected },
  dot: { width: 9, height: 9, borderRadius: 5 },
});
