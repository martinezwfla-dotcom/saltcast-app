import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import type { Activity } from '@/data/activities';
import type { Spot } from '@/data/spots';
import type { DaySummary } from '@/lib/daily';
import type { Forecast, HourForecast, TideEvent, Water } from '@/lib/forecast';
import { surfRead, type SurfRead } from '@/lib/surf';
import { rateHour, type Verdict } from '@/lib/verdict';

/** Saltcast Local insights (user review list, 2026-12-10): things a free user can't work out from the numbers. */

const Hour = 3600 * 1000;

/** Tide height (half-cosine between NOAA highs and lows) and direction at a time. */
export function tideAt(tides: TideEvent[] | undefined, at: number): { height: number; rising: boolean; next: TideEvent } | null {
  if (!tides?.length) return null;
  const next = tides.find((t) => t.time > at);
  const last = [...tides].reverse().find((t) => t.time <= at);
  if (!next || !last) return null;
  const height =
    (last.height + next.height) / 2 + ((last.height - next.height) / 2) * Math.cos((Math.PI * (at - last.time)) / (next.time - last.time));
  return { height, rising: next.type === 'high', next };
}

/** Hours from the nearest low tide. */
function lowTideHours(tides: TideEvent[] | undefined, at: number) {
  const lows = (tides ?? []).filter((t) => t.type === 'low');
  if (!lows.length) return null;
  return Math.min(...lows.map((t) => Math.abs(t.time - at))) / Hour;
}

/** The Saltcast Local surf read for an hour (surfer lingo + sets + wind state + energy). */
export function surfReadFor(h: HourForecast, spot: Spot, tides?: TideEvent[]): SurfRead | null {
  if (h.waveHeight == null && h.swellHeight == null) return null;
  return surfRead({
    size: Math.max(h.waveHeight ?? 0, h.swellHeight ?? 0),
    per: h.swellPeriod ?? h.wavePeriod,
    sd: h.swellDir,
    w: h.wind,
    wd: h.windDir,
    faces: spot.facing,
    seaFt: h.waveHeight,
    seaPer: h.wavePeriod,
    seaDir: h.waveDir,
    swellFt: h.swellHeight,
    lowTideHours: lowTideHours(tides, h.time),
  });
}

/**
 * "Favorable now until 2pm" or the next daylight hour that turns Favorable within `hoursAhead`.
 */
export function nextFavorable(
  forecast: Forecast,
  activity: Activity,
  spot: Spot,
  from: number,
  hoursAhead: number,
): { now: boolean; time: number; until?: number } | null {
  const hours = forecast.hours.slice(from, from + hoursAhead);
  const go = (h: HourForecast) => h.isDay && rateHour(h, activity, spot).verdict === 'go';
  if (hours[0] && go(hours[0])) {
    let k = 1;
    while (k < hours.length && go(hours[k])) k++;
    return { now: true, time: hours[0].time, until: hours[k - 1].time + Hour };
  }
  const h = hours.find(go);
  return h ? { now: false, time: h.time } : null;
}

/* ---------- What the forecast said yesterday (kept on the phone, no extra data) ---------- */

type Snap = { at: number; water: number | null; days: Record<string, Record<string, { v?: Verdict; wind: number | null; seas: number | null }>> };
const SnapKey = (spotId: string, water: Water) => `snap:${spotId}|${water}`;
const Keep = 3 * 24 * Hour;

const dayKey = (t: number, off: number) => new Date(t + off * 1000).toISOString().slice(0, 10);

async function readSnaps(key: string): Promise<Snap[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    const s = raw ? (JSON.parse(raw) as Snap[]) : [];
    return Array.isArray(s) ? s : [];
  } catch {
    return [];
  }
}

export type Yesterday = {
  /** Change in water temperature since about this time yesterday, °F. */
  waterChange: number | null;
  /** Yesterday's forecast for each day (by local date) for this activity. */
  days: Record<string, { v?: Verdict; wind: number | null; seas: number | null }>;
};

/**
 * Saves a small copy of each forecast (water temperature now and each day's rating) a few times a day, and
 * gives back the copy from about a day ago: the water temperature change and what each day's rating was.
 */
export function useYesterday(spot: Spot, water: Water, forecast: Forecast | undefined, index: number, activity: Activity, days: DaySummary[]) {
  const [y, setY] = useState<Yesterday | null>(null);
  const fetchedAt = forecast?.fetchedAt;
  useEffect(() => {
    if (!forecast) return;
    let live = true;
    const key = SnapKey(spot.id, water);
    const off = forecast.utcOffset;
    const waterNow = forecast.hours[index]?.waterTemp ?? null;
    const mine: Snap['days'][string] = {};
    for (const d of days) if (!d.outlook) mine[dayKey(d.time, off)] = { v: d.verdict, wind: d.windMax, seas: d.waveMax };
    (async () => {
      const all = (await readSnaps(key)).filter((s) => forecast.fetchedAt - s.at < Keep);
      // The copy closest to 24 hours old, at least 18 hours old.
      const ref = all.filter((s) => forecast.fetchedAt - s.at >= 18 * Hour).sort((a, b) => b.at - a.at)[0];
      if (live) {
        setY(
          ref
            ? { waterChange: ref.water != null && waterNow != null ? waterNow - ref.water : null, days: ref.days[activity.id] ?? {} }
            : null,
        );
      }
      // Save now: one copy every 3 hours at most, merging activities into the latest copy.
      const last = all[all.length - 1];
      if (last && forecast.fetchedAt - last.at < 3 * Hour) {
        last.days[activity.id] = mine;
        last.water ??= waterNow;
      } else {
        all.push({ at: forecast.fetchedAt, water: waterNow, days: { [activity.id]: mine } });
      }
      AsyncStorage.setItem(key, JSON.stringify(all.slice(-24))).catch(() => {});
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spot.id, water, fetchedAt, activity.id, days.length]);
  return y;
}

/** How sure the forecast is for a day: by how far out it is, one step lower when it changed since yesterday. */
export function confidence(dayIndex: number, changed: boolean): string {
  const levels = ['High', 'Good', 'Fair', 'Low'];
  const base = dayIndex <= 1 ? 0 : dayIndex <= 4 ? 1 : dayIndex <= 7 ? 2 : 3;
  return levels[Math.min(3, base + (changed ? 1 : 0))];
}

export { dayKey };
