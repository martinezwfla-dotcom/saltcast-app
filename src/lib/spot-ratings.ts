import type { Activity } from '@/data/activities';
import type { Spot } from '@/data/spots';
import { chopFeet, forecastPoint, type HourForecast, type Water } from '@/lib/forecast';
import { omFetch } from '@/lib/om';
import { rateHour, type Verdict } from '@/lib/verdict';

/** The rating at a spot right now, with the numbers shown on its map pin. */
export type NowRating = { verdict: Verdict; wind: number | null; windDir: number | null; gusts: number | null; waves: number | null };

type Hourly = Record<string, (number | null)[]> & { time: number[] };
type Reply = { hourly: Hourly };

const FeetPerMeter = 3.28084;
const cToF = (c: number) => (c * 9) / 5 + 32;
/** Ratings are reused for 30 minutes, like forecasts. */
const MaxAge = 30 * 60 * 1000;
const cache = new Map<string, { at: number; ratings: Record<string, NowRating> }>();

async function getAll(url: string): Promise<Reply[]> {
  const res = await omFetch(url); // through the shared forecast, then directly (lib/om.ts)
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  const j = (await res.json()) as Reply | Reply[];
  // Open-Meteo answers a list when asked for several places, and a single object for one.
  return Array.isArray(j) ? j : [j];
}

/**
 * Right-now ratings for many spots in two requests (one weather, one marine), the way the website's spot map
 * does it. Each spot is read at the same point and water as its Today screen, and rated with the same rules.
 */
export async function fetchNowRatings(
  spots: Spot[],
  waterAt: (id: string) => Water,
  activity: Activity,
): Promise<Record<string, NowRating>> {
  if (!spots.length) return {};
  const pts = spots.map((s) => {
    const water = waterAt(s.id);
    return { spot: s, water, ...forecastPoint(s, water) };
  });
  const key = `${activity.id}:${pts.map((p) => `${p.spot.id}@${p.lat},${p.lon}`).join(';')}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < MaxAge) return hit.ratings;

  const base = {
    latitude: pts.map((p) => p.lat).join(','),
    longitude: pts.map((p) => p.lon).join(','),
    timezone: 'GMT',
    timeformat: 'unixtime',
    forecast_days: '2',
  };
  const weatherUrl = `https://api.open-meteo.com/v1/forecast?${new URLSearchParams({
    ...base,
    hourly: 'temperature_2m,precipitation_probability,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high',
    wind_speed_unit: 'kn',
    temperature_unit: 'fahrenheit',
  })}`;
  const marineUrl = `https://marine-api.open-meteo.com/v1/marine?${new URLSearchParams({
    ...base,
    hourly: 'wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_direction,swell_wave_period,sea_surface_temperature',
  })}`;
  const [weather, marine] = await Promise.all([getAll(weatherUrl), getAll(marineUrl).catch(() => [] as Reply[])]);

  const now = Date.now();
  const ratings: Record<string, NowRating> = {};
  pts.forEach((p, n) => {
    const w = weather[n]?.hourly;
    if (!w?.time) return;
    // The hour that holds "now".
    let i = w.time.findIndex((t) => t * 1000 + 3600 * 1000 > now);
    if (i < 0) i = w.time.length - 1;
    const m = marine[n]?.hourly;
    const j = m?.time ? m.time.indexOf(w.time[i]) : -1;
    const wv = (k: string) => w[k]?.[i] ?? null;
    const mv = (k: string) => (j < 0 ? null : (m?.[k]?.[j] ?? null));
    const ft = (v: number | null) => (v == null ? null : v * FeetPerMeter);
    const hour: HourForecast = {
      time: w.time[i] * 1000,
      isDay: wv('is_day') === 1,
      airTemp: wv('temperature_2m'),
      precipChance: wv('precipitation_probability'),
      weatherCode: wv('weather_code'),
      cloudCover: wv('cloud_cover'),
      cloudLow: wv('cloud_cover_low'),
      cloudMid: wv('cloud_cover_mid'),
      cloudHigh: wv('cloud_cover_high'),
      wind: wv('wind_speed_10m'),
      windDir: wv('wind_direction_10m'),
      gusts: wv('wind_gusts_10m'),
      waveHeight: ft(mv('wave_height')),
      waveDir: mv('wave_direction'),
      wavePeriod: mv('wave_period'),
      swellHeight: ft(mv('swell_wave_height')),
      swellDir: mv('swell_wave_direction'),
      swellPeriod: mv('swell_wave_period'),
      waterTemp: mv('sea_surface_temperature') == null ? null : cToF(mv('sea_surface_temperature') as number),
    };
    // Inshore: wind chop, no ocean swell (same as the forecast).
    if (p.water === 'inshore') {
      Object.assign(hour, { waveHeight: chopFeet(hour.wind), sheltered: true, waveDir: hour.windDir, wavePeriod: null, swellHeight: null, swellDir: null, swellPeriod: null });
    }
    ratings[p.spot.id] = {
      verdict: rateHour(hour, activity, p.spot).verdict,
      wind: hour.wind,
      windDir: hour.windDir,
      gusts: hour.gusts,
      waves: hour.waveHeight,
    };
  });
  cache.set(key, { at: now, ratings });
  return ratings;
}
