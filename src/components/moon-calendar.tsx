import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Card, Icon, VerdictColor, VerdictPill } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import type { Spot } from '@/data/spots';
import { floridaOffset, localMidnight, moonTimes, solunar, sunTimes } from '@/lib/astro';
import type { DaySummary } from '@/lib/daily';
import { fetchDayTides, type Forecast, type TideEvent } from '@/lib/forecast';
import { clock, height, type Units } from '@/lib/format';
import { moonInfo } from '@/lib/moon';
import { PlanName, ShowLocal } from '@/lib/pro';
import { UnlockRow } from '@/components/paywall';

const C = Colors.dark;
const Day = 86400000;
const Months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

type Cell = { date: number; dayStart: number; off: number };

/** Explicit week rows with flex:1 cells (percent-width wrap grids can launch squished; see ui.tsx TwoColumnGrid). */
function weeksOf(lead: number, cells: Cell[]): (Cell | null)[][] {
  const all: (Cell | null)[] = [...Array.from({ length: lead }, () => null), ...cells];
  while (all.length % 7) all.push(null);
  return Array.from({ length: all.length / 7 }, (_, i) => all.slice(i * 7, i * 7 + 7));
}

/**
 * Saltcast Local moon calendar (user, 2026-12-10): a rolling 12 months of moon phases worked out on the phone.
 * Tap a day: inside the forecast it opens that day; further out it shows the phase, moonrise and moonset,
 * solunar bite times, sunrise and sunset, and NOAA's predicted high and low tides.
 */
export function MoonCalendar({
  visible,
  onClose,
  spot,
  forecast,
  days,
  units,
  now,
  onOpenDay,
  freeDays,
  onLocked,
}: {
  visible: boolean;
  onClose: () => void;
  spot: Spot;
  forecast: Forecast;
  days: DaySummary[];
  units: Units;
  now: number;
  onOpenDay: (i: number) => void;
  /** Free plan: only this many days ahead open (user, 2026-12-11: free 30 days, Saltcast Local 12 months). */
  freeDays?: number;
  onLocked?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [picked, setPicked] = useState<Cell | null>(null);

  const months = useMemo(() => {
    const start = new Date(now + floridaOffset(now, spot.lon) * 1000);
    const y0 = start.getUTCFullYear();
    const m0 = start.getUTCMonth();
    return Array.from({ length: freeDays ? 2 : 12 }, (_, k) => {
      const y = y0 + Math.floor((m0 + k) / 12);
      const m = (m0 + k) % 12;
      const count = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      const lead = new Date(Date.UTC(y, m, 1)).getUTCDay();
      const cells: Cell[] = Array.from({ length: count }, (_, d) => {
        const noonUtc = Date.UTC(y, m, d + 1, 12);
        const off = floridaOffset(noonUtc, spot.lon);
        return { date: d + 1, dayStart: Date.UTC(y, m, d + 1) - off * 1000, off };
      });
      return { y, m, lead, cells };
    });
  }, [now, spot.lon, freeDays]);

  const today = localMidnight(now, floridaOffset(now, spot.lon));

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.bar}>
          <Pressable onPress={onClose} style={styles.back} accessibilityRole="button" accessibilityLabel="Back">
            <Icon name="chevron.left" size={16} color={C.background} />
            <ThemedText style={styles.backText}>Back</ThemedText>
          </Pressable>
          <ThemedText type="smallBold" style={{ marginLeft: 'auto' }}>
            Moon calendar · {spot.name}
          </ThemedText>
        </View>
        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + Spacing.five }]}>
          {picked ? (
            <DayPanel
              cell={picked}
              spot={spot}
              forecast={forecast}
              days={days}
              units={units}
              now={now}
              onOpenDay={(i) => {
                onClose();
                setTimeout(() => onOpenDay(i), 450);
              }}
              onClose={() => setPicked(null)}
            />
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              {freeDays ? (ShowLocal ? `Free: the next ${freeDays} days. ` : `The next ${freeDays} days. `) : ''}Tap a day for its moon, bite times and tides. Big dots are full and new moons, which bring the strongest tides.
            </ThemedText>
          )}
          {months.map((mo) => (
            <Card key={`${mo.y}-${mo.m}`} style={{ gap: 6 }}>
              <ThemedText type="smallBold">
                {Months[mo.m]} {mo.y}
              </ThemedText>
              <View style={styles.week}>
                {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                  <ThemedText key={i} type="small" themeColor="textSecondary" style={styles.cellHead}>
                    {d}
                  </ThemedText>
                ))}
              </View>
              {weeksOf(mo.lead, mo.cells).map((week, wi) => (
                <View key={wi} style={styles.week}>
                  {week.map((c, ci) => {
                    if (!c) return <View key={`b${ci}`} style={styles.cell} />;
                    const m = moonInfo(c.dayStart + Day / 2);
                    const big = m.name === 'Full moon' || m.name === 'New moon';
                    const isToday = c.dayStart === today;
                    const on = picked?.dayStart === c.dayStart;
                    const past = c.dayStart < today;
                    const locked = !!freeDays && c.dayStart >= today + freeDays * Day;
                    return (
                      <Pressable
                        key={c.date}
                        disabled={past || (locked && !ShowLocal)}
                        onPress={() => (locked ? onLocked?.() : setPicked(c))}
                        accessibilityRole="button"
                        accessibilityLabel={`${Months[mo.m]} ${c.date}: ${m.name}, ${m.pct}% lit`}
                        style={[styles.cell, on && styles.cellOn, isToday && styles.cellToday, (past || locked) && { opacity: 0.35 }]}>
                        <ThemedText type="small" style={{ fontSize: 12 }}>
                          {c.date}
                        </ThemedText>
                        <Icon name={m.symbol} size={big ? 18 : 13} color={big ? C.maybe : C.textSecondary} />
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </Card>
          ))}
          {freeDays ? <UnlockRow text={`The next 12 months of moon phases, bite times and tides with ${PlanName}`} onPress={onLocked} /> : null}
          <ThemedText type="small" themeColor="textSecondary">
            Moon and sun times are worked out on your phone and can be a few minutes off. Tides are NOAA predictions for {forecast.tideStation?.name ?? spot.tideStation.name}.
          </ThemedText>
        </ScrollView>
      </View>
    </Modal>
  );
}

function DayPanel({
  cell,
  spot,
  forecast,
  days,
  units,
  now,
  onOpenDay,
  onClose,
}: {
  cell: Cell;
  spot: Spot;
  forecast: Forecast;
  days: DaySummary[];
  units: Units;
  now: number;
  onOpenDay: (i: number) => void;
  onClose: () => void;
}) {
  const off = cell.off;
  const m = moonInfo(cell.dayStart + Day / 2);
  const mt = moonTimes(cell.dayStart, spot.lat, spot.lon);
  const st = sunTimes(cell.dayStart, spot.lat, spot.lon);
  const bites = solunar(cell.dayStart, spot.lat, spot.lon);
  const fKey = (t: number) => Math.floor((t + forecast.utcOffset * 1000) / Day);
  const dayIndex = days.findIndex((d) => !d.outlook && fKey(d.time) === fKey(cell.dayStart + Day / 2));
  const d = dayIndex >= 0 ? days[dayIndex] : undefined;
  const inForecast = forecast.tides.filter((t) => t.time >= cell.dayStart && t.time < cell.dayStart + Day);
  const covered = forecast.tides.length > 0 && forecast.tides[forecast.tides.length - 1].time > cell.dayStart + Day;
  const station = forecast.tideStation?.id ?? spot.tideStation.id;
  const [fetched, setFetched] = useState<{ key: number; tides: TideEvent[] | null; err?: boolean } | null>(null);
  useEffect(() => {
    if (covered) return;
    let live = true;
    fetchDayTides(station, cell.dayStart)
      .then((t) => live && setFetched({ key: cell.dayStart, tides: t }))
      .catch(() => live && setFetched({ key: cell.dayStart, tides: null, err: true }));
    return () => {
      live = false;
    };
  }, [covered, cell.dayStart, station]);
  const mine = fetched?.key === cell.dayStart ? fetched : null;
  const tides = covered ? inForecast : (mine?.tides ?? null);
  const tideErr = !covered && !!mine?.err;

  const t = (x?: number) => (x == null ? 'none' : clock(x, off));
  const sunNear = (s: number, e: number) => [st.rise, st.set].some((x) => x != null && x >= s - 3600000 && x <= e + 3600000);

  return (
    <Card style={styles.panel}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
        <Icon name={m.symbol} size={30} color={C.maybe} />
        <View style={{ flex: 1 }}>
          <ThemedText type="smallBold">
            {new Date(cell.dayStart + off * 1000).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {m.name}, {m.pct}% lit
          </ThemedText>
        </View>
        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close day">
          <Icon name="xmark.circle.fill" size={22} color={C.textSecondary} />
        </Pressable>
      </View>
      {d && d.verdict ? (
        <Pressable onPress={() => onOpenDay(dayIndex)} style={styles.openDay} accessibilityRole="button">
          <VerdictPill verdict={d.verdict} />
          <ThemedText type="smallBold" style={{ flex: 1, color: VerdictColor[d.verdict] }}>
            Open this day&apos;s forecast
          </ThemedText>
          <Icon name="chevron.right" size={14} />
        </Pressable>
      ) : null}
      <ThemedText type="small">
        <ThemedText type="smallBold">Moon </ThemedText>rises {t(mt.rise)}, sets {t(mt.set)}
        {'   '}
        <ThemedText type="smallBold">Sun </ThemedText>
        {t(st.rise)} to {t(st.set)}
      </ThemedText>
      <ThemedText type="smallBold" style={{ color: C.accent }}>
        BITE TIMES (SOLUNAR)
      </ThemedText>
      {bites.length ? (
        bites.map((b) => (
          <ThemedText key={b.start} type="small">
            <ThemedText type="smallBold">{b.kind} </ThemedText>
            {clock(b.start, off)} to {clock(b.end, off)} · {b.why}
            {sunNear(b.start, b.end) ? ' · near sunrise or sunset, best bet' : ''}
          </ThemedText>
        ))
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          No solunar periods worked out for this day.
        </ThemedText>
      )}
      <ThemedText type="smallBold" style={{ color: C.accent }}>
        TIDES (NOAA)
      </ThemedText>
      {tides == null ? (
        tideErr ? (
          <ThemedText type="small" themeColor="textSecondary">
            Couldn&apos;t load NOAA tides for this day.
          </ThemedText>
        ) : (
          <ActivityIndicator color={C.accent} style={{ alignSelf: 'flex-start' }} />
        )
      ) : (
        <ThemedText type="small">
          {tides.length
            ? tides.map((x) => `${x.type === 'high' ? 'High' : 'Low'} ${clock(x.time, off)} (${height(x.height, units)})`).join(' · ')
            : 'No tides listed.'}
        </ThemedText>
      )}
      {d ? null : cell.dayStart > now ? (
        <ThemedText type="small" themeColor="textSecondary">
          Too far out for a forecast rating. Plan around the moon and tides, then check the forecast closer to the day.
        </ThemedText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.background },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
  },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingLeft: 12, paddingRight: 18, borderRadius: 999, backgroundColor: C.accent },
  backText: { color: C.background, fontWeight: 700, fontSize: 17 },
  body: { padding: Spacing.three, gap: Spacing.three },
  week: { flexDirection: 'row' },
  cellHead: { flex: 1, textAlign: 'center' },
  cell: { flex: 1, height: 46, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 10 },
  cellOn: { backgroundColor: C.backgroundSelected, borderWidth: 1, borderColor: C.accent },
  cellToday: { borderWidth: 1, borderColor: C.maybe },
  panel: { gap: 8, borderWidth: 1, borderColor: C.accent },
  openDay: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: 10, borderRadius: 12, backgroundColor: C.backgroundSelected },
});
