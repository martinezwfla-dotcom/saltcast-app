import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { UnlockRow } from '@/components/paywall';
import { ThemedText } from '@/components/themed-text';
import { NearbyPanel, nearbyTitle } from '@/components/nearby';
import { Card, Icon, VerdictPill } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import type { ActivityId } from '@/data/activities';
import { nearestArea, type LocalLink } from '@/data/local';
import type { Spot } from '@/data/spots';
import { loadStations, pickStations, stationKind, stationLabel, type Station } from '@/lib/buoys';
import { WaterLabels, type Forecast, type Water } from '@/lib/forecast';
import { clock, compass, dayLabel, height, temperature, windSpeed, type Units } from '@/lib/format';
import { tideFishing } from '@/lib/tide-fishing';
import type { TropicalAlert } from '@/lib/tropical';

const C = Colors.dark;

/** Inshore / Nearshore / Offshore, as on the website. */
export function WaterPicker({ value, onChange, activityId }: { value: Water; onChange: (w: Water) => void; activityId: ActivityId }) {
  const surfing = activityId === 'surfing';
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.segment} accessibilityRole="radiogroup" accessibilityLabel="Which water">
        {(Object.keys(WaterLabels) as Water[]).map((w) => {
          const on = (surfing ? 'near' : value) === w;
          return (
            <Pressable
              key={w}
              onPress={() => onChange(w)}
              disabled={surfing}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, disabled: surfing }}
              style={[styles.segItem, on && styles.segOn, surfing && !on && { opacity: 0.4 }]}>
              <ThemedText type="smallBold" style={{ color: on ? C.background : C.text }}>
                {WaterLabels[w].label}
              </ThemedText>
              <ThemedText style={[styles.segDesc, { color: on ? C.background : C.textSecondary }]}>{WaterLabels[w].desc}</ThemedText>
            </Pressable>
          );
        })}
      </View>
      {surfing ? (
        <ThemedText type="small" themeColor="textSecondary">
          Surf forecasts are always for the beach (Nearshore).
        </ThemedText>
      ) : null}
    </View>
  );
}

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 2 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} hr ago`;
};

/** Live NOAA buoy and coastal station readings near the spot. */
export function BuoyCard({ spot, water, units }: { spot: Spot; water: Water; units: Units }) {
  const [stations, setStations] = useState<(Station & { miles: number })[]>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    const run = () =>
      loadStations()
        .then((all) => live && (setStations(pickStations(all, spot.lat, spot.lon, water)), setFailed(false)))
        .catch(() => live && setFailed(true));
    run();
    const timer = setInterval(run, 10 * 60 * 1000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [spot.lat, spot.lon, water]);

  const title = water === 'off' ? 'Live offshore buoys' : water === 'inshore' ? 'Live inshore stations' : 'Live buoys near the beach';
  return (
    <Card>
      <View style={styles.rowCenter}>
        <View style={styles.liveDot} />
        <ThemedText type="smallBold">{title}</ThemedText>
      </View>
      {failed ? (
        <ThemedText type="small" themeColor="textSecondary">
          Live buoy readings are unavailable right now.
        </ThemedText>
      ) : !stations ? (
        <ActivityIndicator color={C.accent} />
      ) : !stations.length ? (
        <ThemedText type="small" themeColor="textSecondary">
          No stations reporting nearby right now.
        </ThemedText>
      ) : (
        stations.map((s) => (
          <Pressable
            key={s.id}
            onPress={() => WebBrowser.openBrowserAsync(`https://www.ndbc.noaa.gov/station_page.php?station=${s.id.toLowerCase()}`)}
            accessibilityRole="link"
            style={styles.station}>
            <View style={{ flex: 1, gap: 2 }}>
              <ThemedText type="smallBold" themeColor="accent">
                {stationLabel(s)}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {stationKind(s.id) ? `${stationKind(s.id)} station · ` : ''}
                {Math.round(s.miles)} mi away · {ago(s.time)}
              </ThemedText>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 2 }}>
              {s.wind != null ? (
                <ThemedText type="smallBold">
                  {compass(s.windDir)} {windSpeed(s.wind, units)}
                  {s.gust != null ? ` g${Math.round(units === 'metric' ? s.gust * 1.852 : s.gust)}` : ''}
                </ThemedText>
              ) : null}
              <ThemedText type="small">
                {[
                  s.waves != null ? `${height(s.waves, units)}${s.period != null ? ` @ ${Math.round(s.period)}s` : ''}` : '',
                  s.waterTemp != null ? `${temperature(s.waterTemp, units)} water` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </ThemedText>
            </View>
          </Pressable>
        ))
      )}
      <Pressable onPress={() => WebBrowser.openBrowserAsync('https://www.ndbc.noaa.gov/obs.shtml')} accessibilityRole="link">
        <ThemedText type="small" themeColor="accent">
          NOAA National Data Buoy Center map
        </ThemedText>
      </Pressable>
    </Card>
  );
}

/** "Florida Keys fishing forecast (Florida Sportsman)" -> name + source, so long titles read cleanly on two lines. */
function splitTitle(t: string) {
  const m = /^(.*\S)\s*\(([^()]+)\)$/.exec(t);
  return m ? { name: m[1], source: m[2] } : { name: t, source: '' };
}

function LinkList({ links }: { links: LocalLink[] }) {
  return (
    <View style={styles.list}>
      {links.map((l) => {
        const { name, source } = splitTitle(l.title);
        return (
          <Pressable
            key={l.url}
            onPress={() => WebBrowser.openBrowserAsync(l.url)}
            accessibilityRole="link"
            accessibilityHint="Opens in your browser"
            style={({ pressed }) => [styles.link, pressed && { opacity: 0.7 }]}>
            <View style={{ flex: 1, gap: 1 }}>
              <ThemedText type="smallBold" themeColor="accent">
                {name}
              </ThemedText>
              {source ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {source}
                </ThemedText>
              ) : null}
            </View>
            <Icon name="arrow.up.right" size={14} />
          </Pressable>
        );
      })}
    </View>
  );
}

type Section = 'cams' | 'report' | 'nearby';

/** One full-width row: icon, title, short line under it, and a chevron that flips when open. */
function SectionRow({ icon, title, sub, on, onPress, first }: { icon: string; title: string; sub: string; on: boolean; onPress: () => void; first?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ expanded: on }}
      style={({ pressed }) => [styles.row, !first && styles.rowLine, pressed && { opacity: 0.7 }]}>
      <View style={[styles.rowIcon, on && { backgroundColor: C.accent }]}>
        <Icon name={icon as never} size={16} color={on ? C.background : C.accent} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <ThemedText type="smallBold">{title}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {sub}
        </ThemedText>
      </View>
      <Icon name={on ? 'chevron.up' : 'chevron.down'} size={14} color={C.textSecondary} />
    </Pressable>
  );
}

/** Nearby places, live cams and local fishing or surf reports for the spot's area, as tidy rows that open in place. */
export function LocalCard({ spot, activityId }: { spot: Spot; activityId: ActivityId }) {
  const [open, setOpen] = useState<Section>();
  const near = nearestArea(spot.lat, spot.lon);
  const area = near?.area;
  const report = !area ? [] : activityId === 'surfing' ? area.surfing : area.fishing;
  const reportName = activityId === 'surfing' ? 'Surf' : 'Fishing';
  const toggle = (s: Section) => setOpen(open === s ? undefined : s);
  return (
    <Card style={{ gap: 0 }}>
      <ThemedText style={[styles.title, { paddingBottom: Spacing.one }]}>Around {spot.name}</ThemedText>
      <SectionRow first icon="mappin.and.ellipse" title={nearbyTitle(activityId)} sub="Map and list, with directions" on={open === 'nearby'} onPress={() => toggle('nearby')} />
      {open === 'nearby' ? (
        <View style={styles.panel}>
          <NearbyPanel key={`${spot.id}:${activityId}`} spot={spot} activityId={activityId} />
        </View>
      ) : null}
      {area?.cams.length ? (
        <SectionRow icon="video" title="Live cams" sub={`Beach and water cams near ${near?.exact ? spot.name : area.name}`} on={open === 'cams'} onPress={() => toggle('cams')} />
      ) : null}
      {open === 'cams' && area ? <LinkList links={area.cams} /> : null}
      {report.length ? (
        <SectionRow icon="doc.text" title={`${reportName} report`} sub="Latest local report from the pros" on={open === 'report'} onPress={() => toggle('report')} />
      ) : null}
      {open === 'report' ? <LinkList links={report} /> : null}
    </Card>
  );
}

/** Incoming and outgoing tide stretches in daylight for today and the next two days. */
export function TideFishingCard({
  forecast,
  spot,
  now,
  days: span = 3,
  locked = false,
}: {
  forecast: Forecast;
  spot: Spot;
  now: number;
  days?: number;
  /** Free plan: a teaser (today's stretches with the times hidden) and an unlock line. */
  locked?: boolean;
}) {
  const days = tideFishing(forecast, spot, now, locked ? 1 : span);
  const near = nearestArea(spot.lat, spot.lon);
  const season = near?.exact ? near.area.season : undefined;
  if (!days.length && !season) return null;
  const off = forecast.utcOffset;
  return (
    <Card>
      <ThemedText style={styles.title}>Bite times</ThemedText>
      {season ? (
        <ThemedText type="small">
          <ThemedText type="smallBold" themeColor="accent">
            SEASON{'  '}
          </ThemedText>
          {season}
        </ThemedText>
      ) : null}
      <ThemedText type="small" themeColor="textSecondary">
        Fish feed best while the tide is moving. These are the incoming and outgoing stretches in daylight, skipping the slack water
        around each high and low. Tides from NOAA {spot.tideStation.name}.
      </ThemedText>
      {days.map((d) => (
        <View key={d.day} style={styles.tideDay}>
          <ThemedText type="smallBold">{dayLabel(d.day, off, now)}</ThemedText>
          {d.stretches.length ? (
            d.stretches.map((s) => (
              <View key={s.start} style={[styles.stretch, s.best && styles.stretchBest]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <ThemedText type="smallBold">
                    {locked ? '•• to ••' : `${clock(s.start, off)} to ${clock(s.end, off)}`}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {s.direction} tide
                    {locked ? '' : ` · ${s.range.toFixed(1)} ft`}
                    {!locked && s.prime ? ` · ${s.prime}` : ''}
                    {s.best ? ' · Best bet' : ''}
                  </ThemedText>
                </View>
                {locked ? <Icon name="lock.fill" size={14} color={C.maybe} /> : s.verdict ? <VerdictPill verdict={s.verdict} /> : null}
              </View>
            ))
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              No moving tide in daylight.
            </ThemedText>
          )}
        </View>
      ))}
      {locked ? <UnlockRow text="See bite times for the full week with Saltcast Local" /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', gap: 6 },
  segItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: C.backgroundElement,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: C.border,
  },
  segOn: { backgroundColor: C.accent, borderColor: C.accent },
  segDesc: { fontSize: 11, lineHeight: 14 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.go },
  station: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: 10,
    borderRadius: 12,
    backgroundColor: C.backgroundSelected,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border },
  rowIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: C.backgroundSelected },
  panel: { paddingBottom: Spacing.two, gap: Spacing.two },
  link: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: 12, borderRadius: 12, backgroundColor: C.backgroundSelected },
  list: { gap: 8, paddingBottom: Spacing.two },
  title: { fontSize: 17, lineHeight: 22, fontWeight: 700 },
  tideDay: { gap: 6, paddingTop: Spacing.one },
  stretch: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: 10, borderRadius: 12, backgroundColor: C.backgroundSelected },
  stretchBest: { borderWidth: 1, borderColor: C.go },
});

/**
 * Safety heads-up for the next 12 hours, the same checks as the website's alert box:
 * tropical warnings and watches, lightning, gale force, small craft and caution levels,
 * rip currents for surfing, and the hurricane season reminder.
 */
export function SafetyAlerts({
  hours,
  activityId,
  tropical,
  utcOffset,
  onTracker,
}: {
  hours: Forecast['hours'];
  activityId: ActivityId;
  tropical?: TropicalAlert;
  utcOffset: number;
  onTracker: () => void;
}) {
  const next12 = hours.slice(0, 12);
  const alerts: { level: 'nogo' | 'warn'; title: string; text: string }[] = [];
  if (tropical) {
    alerts.push({
      level: tropical.level === 'warn' ? 'nogo' : 'warn',
      title: tropical.event,
      text:
        tropical.level === 'warn'
          ? 'In effect here. Stay off the water and follow local emergency orders.'
          : 'In effect here. Tropical storm or hurricane conditions are possible within 48 hours.',
    });
  }
  const storm = next12.find((h) => h.weatherCode != null && h.weatherCode >= 95);
  if (storm) {
    alerts.push({
      level: 'nogo',
      title: 'Lightning',
      text: `Thunderstorms in the forecast within 12 hours, starting around ${clock(storm.time, utcOffset)}. Get off the water before storms arrive.`,
    });
  }
  const maxW = Math.max(0, ...next12.map((h) => h.wind ?? 0));
  const maxH = Math.max(0, ...next12.map((h) => h.waveHeight ?? 0));
  const r1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1);
  if (maxW >= 34) {
    alerts.push({ level: 'nogo', title: 'Gale force', text: `Winds reach ${Math.round(maxW)} kt in the next 12 hours.` });
  } else if (maxW >= 20 || maxH >= 7) {
    alerts.push({
      level: 'warn',
      title: 'Small craft',
      text: `Advisory-level conditions in the next 12 hours: wind up to ${Math.round(maxW)} kt, seas up to ${r1(maxH)} ft. Check for an official NWS advisory.`,
    });
  } else if (maxW >= 15 || maxH >= 4) {
    alerts.push({
      level: 'warn',
      title: 'Caution',
      text: `Wind up to ${Math.round(maxW)} kt and seas up to ${r1(maxH)} ft in the next 12 hours. Small boats use caution.`,
    });
  }
  const surf = Math.max(next12[0]?.waveHeight ?? 0, next12[0]?.swellHeight ?? 0);
  if (activityId === 'surfing' && surf >= 3) {
    alerts.push({ level: 'warn', title: 'Rip currents', text: 'Surf of 3 ft or more raises rip-current risk. Swim near a lifeguard.' });
  }
  const month = new Date().getMonth() + 1;
  const season = !tropical && month >= 6 && month <= 11;
  if (!alerts.length && !season) return null;
  return (
    <Card style={{ gap: Spacing.two }}>
      {alerts.map((a) => (
        <View key={a.title} style={[safety.row, { borderLeftColor: a.level === 'nogo' ? Colors.dark.noGo : Colors.dark.maybe }]}>
          <ThemedText type="smallBold" style={{ color: a.level === 'nogo' ? Colors.dark.noGo : Colors.dark.maybe }}>
            {a.title}
          </ThemedText>
          <ThemedText type="small">{a.text}</ThemedText>
        </View>
      ))}
      {season ? (
        <Pressable onPress={onTracker} accessibilityRole="button" style={[safety.row, { borderLeftColor: Colors.dark.border }]}>
          <ThemedText type="smallBold" themeColor="textSecondary">
            Hurricane season
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            June through November. Check the hurricane tracker before any trip offshore.
          </ThemedText>
        </Pressable>
      ) : tropical ? (
        <Pressable onPress={onTracker} accessibilityRole="link">
          <ThemedText type="smallBold" themeColor="accent">
            Open the tropics tracker
          </ThemedText>
        </Pressable>
      ) : null}
    </Card>
  );
}

const safety = StyleSheet.create({
  row: { borderLeftWidth: 3, paddingLeft: 10, gap: 2 },
});
