import type { Activity } from '@/data/activities';
import { isSurfSpot, Spots, type Spot } from '@/data/spots';
import { summarizeDays, type DaySummary } from '@/lib/daily';
import { chopFeet, forecastPoint, type Forecast, type HourForecast, type Water } from '@/lib/forecast';
import { omFetch } from '@/lib/om';

/**
 * Day ratings at the Saltcast spots closest to a place (within 60 miles), for the day page's "Better nearby"
 * line (Saltcast Local). Two requests for all of them together (one weather, one marine), kept 30 minutes.
 */
type Hourly = Record<string, (number | null)[]> & { time: number[] };
type Reply = { hourly: Hourly };

const FeetPerMeter = 3.28084;
const MaxAge = 30 * 60 * 1000;
const cache = new Map<string, { at: number; forecasts: { spot: Spot; miles: number; forecast: Forecast }[] }>();

export function milesBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const k = Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  return Math.sqrt((a.lat - b.lat) ** 2 + ((a.lon - b.lon) * k) ** 2) * 69;
}

async function getAll(url: string): Promise<Reply[]> {
  const res = await omFetch(url);
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  const j = (await res.json()) as Reply | Reply[];
  return Array.isArray(j) ? j : [j];
}

async function neighborForecasts(spot: Spot, water: Water, activity: Activity, utcOffset: number) {
  const near = Spots.filter((s) => s.id !== spot.id && (activity.id !== 'surfing' || isSurfSpot(s)))
    .map((s) => ({ s, miles: milesBetween(spot, s) }))
    .filter((x) => x.miles <= 60)
    .sort((a, b) => a.miles - b.miles)
    .slice(0, 3);
  if (!near.length) return [];
  const w = activity.id === 'surfing' ? 'near' : water;
  const key = `${spot.id}|${w}|${activity.id}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < MaxAge) return hit.forecasts;
  const pts = near.map((x) => forecastPoint(x.s, w));
  const base = {
    latitude: pts.map((p) => p.lat).join(','),
    longitude: pts.map((p) => p.lon).join(','),
    timezone: 'GMT',
    timeformat: 'unixtime',
    forecast_days: '10',
  };
  const [weather, marine] = await Promise.all([
    getAll(
      `https://api.open-meteo.com/v1/forecast?${new URLSearchParams({
        ...base,
        hourly: 'temperature_2m,precipitation_probability,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day,cloud_cover',
        wind_speed_unit: 'kn',
        temperature_unit: 'fahrenheit',
      })}`,
    ),
    getAll(
      `https://marine-api.open-meteo.com/v1/marine?${new URLSearchParams({
        ...base,
        hourly: 'wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_direction,swell_wave_period',
      })}`,
    ).catch(() => [] as Reply[]),
  ]);
  const forecasts = near.flatMap((x, n) => {
    const wh = weather[n]?.hourly;
    if (!wh?.time) return [];
    const m = marine[n]?.hourly;
    const mIndex = new Map((m?.time ?? []).map((t, i) => [t, i]));
    const ft = (v: number | null | undefined) => (v == null ? null : v * FeetPerMeter);
    const hours: HourForecast[] = wh.time.map((t, i) => {
      const j = mIndex.get(t);
      const mv = (k: string) => (j == null ? null : (m?.[k]?.[j] ?? null));
      const h: HourForecast = {
        time: t * 1000,
        isDay: wh.is_day?.[i] === 1,
        airTemp: wh.temperature_2m?.[i] ?? null,
        precipChance: wh.precipitation_probability?.[i] ?? null,
        weatherCode: wh.weather_code?.[i] ?? null,
        cloudCover: wh.cloud_cover?.[i] ?? null,
        wind: wh.wind_speed_10m?.[i] ?? null,
        windDir: wh.wind_direction_10m?.[i] ?? null,
        gusts: wh.wind_gusts_10m?.[i] ?? null,
        waveHeight: ft(mv('wave_height')),
        waveDir: mv('wave_direction'),
        wavePeriod: mv('wave_period'),
        swellHeight: ft(mv('swell_wave_height')),
        swellDir: mv('swell_wave_direction'),
        swellPeriod: mv('swell_wave_period'),
        waterTemp: null,
      };
      if (w === 'inshore') {
        Object.assign(h, { waveHeight: chopFeet(h.wind), sheltered: true, waveDir: h.windDir, wavePeriod: null, swellHeight: null, swellDir: null, swellPeriod: null });
      }
      return h;
    });
    const forecast: Forecast = { spotId: x.s.id, water: w, fetchedAt: Date.now(), utcOffset, hours, tides: [] };
    return [{ spot: x.s, miles: x.miles, forecast }];
  });
  cache.set(key, { at: Date.now(), forecasts });
  return forecasts;
}

/** Each nearby spot's summary for the local day that holds `dayTime`. */
export async function nearbyDay(
  spot: Spot,
  water: Water,
  activity: Activity,
  utcOffset: number,
  dayTime: number,
  now: number,
): Promise<{ spot: Spot; miles: number; day: DaySummary }[]> {
  const list = await neighborForecasts(spot, water, activity, utcOffset);
  const key = (t: number) => Math.floor((t + utcOffset * 1000) / 86400000);
  return list.flatMap((x) => {
    const d = summarizeDays(x.forecast, activity, x.spot, now, 10).find((s) => key(s.time) === key(dayTime));
    return d && d.verdict ? [{ spot: x.spot, miles: x.miles, day: d }] : [];
  });
}
