import { isWetHour, rainHint, skyLevel, type HourForecast } from '@/lib/forecast';

export type Units = 'imperial' | 'metric';

const Compass = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

export function compass(deg: number | null) {
  if (deg == null) return '';
  return Compass[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}

export function windSpeed(kt: number | null, units: Units) {
  if (kt == null) return '--';
  return units === 'metric' ? `${Math.round(kt * 1.852)} km/h` : `${Math.round(kt)} kt`;
}

export function height(ft: number | null, units: Units) {
  if (ft == null) return '--';
  return units === 'metric' ? `${(ft / 3.28084).toFixed(1)} m` : `${ft.toFixed(1)} ft`;
}

export function temperature(f: number | null, units: Units) {
  if (f == null) return '--';
  return units === 'metric' ? `${Math.round(((f - 32) * 5) / 9)}°C` : `${Math.round(f)}°F`;
}

/** Short temperature without the unit letter, for high/low pairs: "72°". */
export function degrees(f: number | null | undefined, units: Units) {
  if (f == null) return '--';
  return `${Math.round(units === 'metric' ? ((f - 32) * 5) / 9 : f)}°`;
}

/** Today's high and low, "H 72° · L 58°", or '' when the forecast has no temperatures. */
export function highLow(high: number | null | undefined, low: number | null | undefined, units: Units) {
  if (high == null || low == null) return '';
  return `H ${degrees(high, units)} · L ${degrees(low, units)}`;
}

/**
 * Times are shown in the spot's own time zone. Shifting by the spot's UTC offset and
 * reading UTC fields avoids depending on time zone support in the JS engine.
 */
function shifted(time: number, utcOffset: number) {
  return new Date(time + utcOffset * 1000);
}

const Days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function clock(time: number, utcOffset: number) {
  const d = shifted(time, utcOffset);
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const suffix = h < 12 ? 'am' : 'pm';
  return m === 0 ? `${h12}${suffix}` : `${h12}:${String(m).padStart(2, '0')}${suffix}`;
}

/** "Today", "Tomorrow" or the weekday. `tomorrow: false` names tomorrow by its weekday, as the 5-day list does (user, 2026-12-12). */
export function dayLabel(time: number, utcOffset: number, now: number, { tomorrow = true }: { tomorrow?: boolean } = {}) {
  const d = shifted(time, utcOffset);
  const today = shifted(now, utcOffset);
  const dayIndex = (x: Date) => Math.floor(x.getTime() / 86400000);
  const diff = dayIndex(d) - dayIndex(today);
  if (diff === 0) return 'Today';
  if (diff === 1 && tomorrow) return 'Tomorrow';
  return Days[d.getUTCDay()];
}

export function timeRange(start: number, end: number, utcOffset: number, now: number) {
  return `${dayLabel(start, utcOffset, now)} ${clock(start, utcOffset)} to ${clock(end, utcOffset)}`;
}

/** WMO weather codes, as used by Open-Meteo. */
export function weatherText(code: number | null, isDay = true) {
  if (code == null) return 'Unknown';
  if (code === 0) return isDay ? 'Sunny' : 'Clear';
  if (code === 1) return isDay ? 'Mostly sunny' : 'Mostly clear';
  if (code === 2) return 'Partly cloudy';
  if (code === 3) return 'Cloudy';
  if (code <= 48) return 'Foggy';
  if (code <= 57) return 'Drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Showers';
  if (code <= 86) return 'Snow showers';
  return 'Thunderstorms';
}

/** A one or two word version of weatherText that fits the hourly cards. */
export function weatherShort(code: number | null, isDay = true) {
  if (code == null) return '--';
  if (code <= 1) return isDay ? 'Sunny' : 'Clear';
  if (code === 2) return 'Pt. cloudy';
  if (code === 3) return 'Cloudy';
  if (code <= 48) return 'Foggy';
  if (code <= 57) return 'Drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 86) return 'Showers';
  return 'Storms';
}

export function weatherSymbol(code: number | null, isDay: boolean) {
  if (code == null) return 'questionmark' as const;
  if (code === 0) return isDay ? ('sun.max.fill' as const) : ('moon.stars.fill' as const);
  if (code <= 2) return isDay ? ('cloud.sun.fill' as const) : ('cloud.moon.fill' as const);
  if (code === 3) return 'cloud.fill' as const;
  if (code <= 48) return 'cloud.fog.fill' as const;
  if (code <= 67) return 'cloud.rain.fill' as const;
  if (code <= 86) return 'cloud.heavyrain.fill' as const;
  return 'cloud.bolt.rain.fill' as const;
}

const DaySky = ['Sunny', 'Mostly sunny', 'Partly cloudy', 'Mostly cloudy', 'Cloudy'];
const NightSky = ['Clear', 'Mostly clear', 'Partly cloudy', 'Mostly cloudy', 'Cloudy'];
const ShortSky = ['', '', 'Pt. cloudy', 'M. cloudy', 'Cloudy'];

/**
 * The sky for one hour, the same everywhere (now line, hour cards, Weather card): storms, fog and rain
 * first (the station's report when it has one), then a high rain chance, then how cloudy it looks.
 */
export function hourSky(h: HourForecast, short = false) {
  const code = h.weatherCode;
  if ((code != null && code >= 95) || h.obs?.storm) return short ? 'Storms' : 'Thunderstorms';
  if ((code != null && code >= 45 && code <= 48) || h.obs?.fog) return 'Foggy';
  if (h.obs?.wet) return /drizzle/i.test(h.obs.text) ? 'Drizzle' : /light/i.test(h.obs.text) ? (short ? 'Lt. rain' : 'Light rain') : 'Rain';
  if (isWetHour(h) && code != null) return code <= 57 ? 'Drizzle' : code <= 67 ? 'Rain' : 'Showers';
  const hint = rainHint(h);
  if (hint) return short ? (hint === 'Rain likely' ? 'Rain likely' : 'Rain chance') : hint;
  const level = skyLevel(h);
  if (level == null) return short ? '--' : '';
  if (short && ShortSky[level]) return ShortSky[level];
  return (h.isDay ? DaySky : NightSky)[level];
}

/** The SF Symbol for one hour, matching hourSky. */
export function hourSymbol(h: HourForecast) {
  const code = h.weatherCode;
  if ((code != null && code >= 95) || h.obs?.storm) return 'cloud.bolt.rain.fill' as const;
  if ((code != null && code >= 45 && code <= 48) || h.obs?.fog) return 'cloud.fog.fill' as const;
  if (isWetHour(h)) return 'cloud.rain.fill' as const;
  if (rainHint(h)) return h.isDay ? ('cloud.sun.rain.fill' as const) : ('cloud.moon.rain.fill' as const);
  const level = skyLevel(h);
  if (level == null) return weatherSymbol(code, h.isDay);
  if (level === 0) return h.isDay ? ('sun.max.fill' as const) : ('moon.stars.fill' as const);
  if (level <= 2) return h.isDay ? ('cloud.sun.fill' as const) : ('cloud.moon.fill' as const);
  return 'cloud.fill' as const;
}
