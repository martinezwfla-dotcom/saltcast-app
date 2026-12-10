import type { Forecast, SkyObs } from '@/lib/forecast';
import { currentHourIndex } from '@/lib/forecast';

/**
 * The sky the nearest coastal airport weather station (NWS ASOS) measures right now, so "now" says
 * Cloudy or Light rain when it is, even when the forecast model thinks it is clear. Spots are just
 * offshore, so stations come from this list instead of the NWS points lookup (which fails over water).
 */
const Stations: [string, number, number][] = [
  ['KPNS', 30.473, -87.187], ['KDTS', 30.4, -86.472], ['KECP', 30.358, -85.796], ['KAAF', 29.727, -85.027],
  ['KCDK', 29.134, -83.05], ['KTPA', 27.975, -82.533], ['KPIE', 27.911, -82.687], ['KSPG', 27.765, -82.627],
  ['KSRQ', 27.395, -82.554], ['KVNC', 27.072, -82.44], ['KPGD', 26.92, -81.991], ['KFMY', 26.587, -81.863],
  ['KAPF', 26.152, -81.775], ['KMKY', 25.995, -81.672], ['KMTH', 24.726, -81.051], ['KEYW', 24.556, -81.759],
  ['KHST', 25.488, -80.384], ['KMIA', 25.788, -80.317], ['KFLL', 26.072, -80.153], ['KPMP', 26.247, -80.111],
  ['KBCT', 26.378, -80.108], ['KPBI', 26.683, -80.096], ['KSUA', 27.182, -80.221], ['KFPR', 27.497, -80.373],
  ['KVRB', 27.655, -80.418], ['KMLB', 28.103, -80.645], ['KTIX', 28.515, -80.799], ['KEVB', 29.056, -80.948],
  ['KDAB', 29.18, -81.058], ['KFIN', 29.467, -81.206], ['KSGJ', 29.959, -81.34], ['KNRB', 30.392, -81.424],
  ['KJAX', 30.494, -81.688], ['KFHB', 30.612, -81.461],
];

/** Within this distance a station's sky is a fair read of the spot's. */
const MaxKm = 45;
/** Observations older than this are ignored. */
const MaxAgeMs = 90 * 60 * 1000;
const LayerCover: Record<string, number> = { SKC: 0, CLR: 0, FEW: 20, SCT: 45, BKN: 75, OVC: 100, VV: 100 };

function km(lat1: number, lon1: number, lat2: number, lon2: number) {
  const r = Math.PI / 180;
  const x = (lon2 - lon1) * r * Math.cos(((lat1 + lat2) / 2) * r);
  const y = (lat2 - lat1) * r;
  return 6371 * Math.hypot(x, y);
}

type NwsObs = {
  properties?: {
    timestamp?: string;
    textDescription?: string;
    cloudLayers?: { amount?: string }[];
    presentWeather?: { weather?: string; rawString?: string }[];
  };
};

async function latest(station: string): Promise<SkyObs | null> {
  const res = await fetch(`https://api.weather.gov/stations/${station}/observations/latest`, {
    headers: { Accept: 'application/geo+json', 'User-Agent': 'SaltcastFlorida app (saltcastflorida.com)' },
  });
  if (!res.ok) return null;
  const p = ((await res.json()) as NwsObs).properties ?? {};
  const time = Date.parse(p.timestamp ?? '');
  if (Number.isNaN(time) || Date.now() - time > MaxAgeMs) return null;
  const layers = (p.cloudLayers ?? []).map((l) => LayerCover[l.amount ?? '']).filter((v): v is number => v != null);
  const text = p.textDescription ?? '';
  const wx = `${text} ${(p.presentWeather ?? []).map((w) => `${w.weather ?? ''} ${w.rawString ?? ''}`).join(' ')}`.toLowerCase();
  const storm = /thunder|\bts/.test(wx);
  const wet = storm || /rain|drizzle|shower|\bra\b|\bdz\b|\bsh/.test(wx);
  const fog = /fog|\bfg\b/.test(wx) && !/patches|partial|shallow/.test(wx);
  const cover = layers.length ? Math.max(...layers) : /overcast/i.test(text) ? 100 : /mostly cloudy/i.test(text) ? 75 : null;
  if (cover == null && !wet && !fog) return null;
  return { cover, wet, storm, fog, text, station, time };
}

const cache = new Map<string, { at: number; obs: SkyObs | null }>();

/** The freshest observation from the nearest station or two, or null (offline, too far, or too old). */
export async function fetchSkyObs(lat: number, lon: number): Promise<SkyObs | null> {
  const near = Stations.map(([id, a, b]) => ({ id, d: km(lat, lon, a, b) }))
    .filter((s) => s.d <= MaxKm)
    .sort((a, b) => a.d - b.d)
    .slice(0, 2);
  for (const s of near) {
    const hit = cache.get(s.id);
    if (hit && Date.now() - hit.at < 10 * 60 * 1000) {
      if (hit.obs) return hit.obs;
      continue;
    }
    const obs = await latest(s.id).catch(() => null);
    cache.set(s.id, { at: Date.now(), obs });
    if (obs) return obs;
  }
  return null;
}

/** A copy of the forecast with the observation on the current hour (and on no other hour). */
export function attachSkyObs(forecast: Forecast, obs: SkyObs | null): Forecast {
  const hours = forecast.hours.map((h) => (h.obs ? { ...h, obs: undefined } : h));
  if (obs && Date.now() - obs.time <= MaxAgeMs) {
    const i = currentHourIndex(forecast, Date.now());
    if (hours[i] && hours[i].time <= Date.now()) hours[i] = { ...hours[i], obs };
  }
  return { ...forecast, hours };
}
