import type { Region, Spot } from '@/data/spots';
import { localMidnight, solunar, sunTimes } from '@/lib/astro';
import { skyLevel, type Forecast, type HourForecast, type Water } from '@/lib/forecast';
import { clock } from '@/lib/format';
import { tideAt } from '@/lib/local-insights';
import { moonInfo } from '@/lib/moon';
import { tideFishing } from '@/lib/tide-fishing';

/**
 * Today tab, Fishing: a "fishing right now" read like surfing's wave-quality line (user, 2026-12-11), different for
 * Inshore, Nearshore and Offshore and for the time of day the user is looking.
 * Free: the tide (or the offshore ride) and the next bite time, both already free elsewhere in the app.
 * Saltcast Local: what's likely biting at this water temperature and season, where to fish at this time of day,
 * water clarity (or the ride), wind against the tide or the Gulf Stream, the pressure trend and the moon's pull.
 */

const Hour = 3600 * 1000;

export type DayPart = 'night' | 'dawn' | 'morning' | 'midday' | 'afternoon' | 'dusk';

export type FishPoint = { tag: string; text: string };

export type FishRead = {
  /** Bold lead: "Incoming tide · high at 1:12 PM" (inshore, nearshore) or "Seas 2-3 ft at 8 s · Comfortable ride" (offshore). */
  head: string;
  /** Bite time now or next, matching the Bite times tab (moving tide in daylight). */
  bite?: { now: boolean; text: string };
  /** Saltcast Local: one tagged line per point, best first ("Dawn", "Water", "Wind", "Pressure", "Moon"). */
  points: FishPoint[];
  /** Saltcast Local: species likely biting, for a chip row. */
  species: string[];
  part: DayPart;
};

type Fish = { name: string; water: Water[]; months?: number[]; min?: number; max?: number; regions?: Region[]; notRegions?: Region[] };

const AllYear = undefined;
const WinterMonths = [11, 12, 1, 2, 3, 4];

/**
 * Florida fish by water and season, rough water temperature ranges in °F (most likely first). Kept to common,
 * well-known patterns; no size or season limits (those are FWC's to give).
 */
const FISH: Fish[] = [
  // Inshore: bays, ICW, flats, docks.
  { name: 'redfish', water: ['inshore'], months: AllYear, min: 55, max: 88 },
  { name: 'trout', water: ['inshore'], months: AllYear, min: 52, max: 82 },
  { name: 'sheepshead', water: ['inshore', 'near'], months: WinterMonths, min: 50, max: 74 },
  { name: 'snook', water: ['inshore'], months: [3, 4, 5, 6, 7, 8, 9, 10, 11], min: 68, notRegions: ['Panhandle'] },
  { name: 'black drum', water: ['inshore'], months: [11, 12, 1, 2, 3, 4], min: 50, max: 74 },
  { name: 'flounder', water: ['inshore'], months: [10, 11, 12], min: 55, max: 76 },
  { name: 'tarpon', water: ['inshore', 'near'], months: [5, 6, 7, 8, 9], min: 75, notRegions: ['Panhandle'] },
  { name: 'mangrove snapper', water: ['inshore'], months: [5, 6, 7, 8, 9, 10], min: 72 },
  { name: 'bonefish', water: ['inshore'], regions: ['Keys'], min: 70 },
  // Nearshore: beach, piers, jetties, nearshore reefs and wrecks.
  { name: 'pompano', water: ['near'], months: [11, 12, 1, 2, 3, 4], min: 58, max: 76, notRegions: ['Keys'] },
  { name: 'whiting', water: ['near'], months: AllYear, min: 55, max: 80, notRegions: ['Keys'] },
  { name: 'Spanish mackerel', water: ['near'], months: [3, 4, 5, 9, 10, 11], min: 66, max: 84 },
  { name: 'bluefish', water: ['near'], months: [11, 12, 1, 2, 3], min: 54, max: 69, regions: ['Atlantic'] },
  { name: 'cobia', water: ['near'], months: [2, 3, 4, 5], min: 66, max: 76 },
  { name: 'bull redfish', water: ['near'], months: [8, 9, 10, 11], min: 70, max: 84 },
  { name: 'yellowtail snapper', water: ['near'], regions: ['Keys'], min: 70 },
  { name: 'gag grouper', water: ['near'], months: [11, 12, 1, 2, 3], max: 72, regions: ['Gulf', 'Panhandle'] },
  { name: 'kingfish', water: ['near', 'off'], months: [3, 4, 5, 9, 10, 11, 12], min: 68, max: 82 },
  // Offshore: blue water and deep reefs.
  { name: 'sailfish', water: ['off'], months: [11, 12, 1, 2, 3, 4], min: 72, max: 81, regions: ['Atlantic', 'Keys'] },
  { name: 'blackfin tuna', water: ['off'], months: [11, 12, 1, 2, 3, 4, 5], min: 70, max: 80, regions: ['Atlantic', 'Keys'] },
  { name: 'wahoo', water: ['off'], months: [10, 11, 12, 1, 2, 3], min: 70, max: 79 },
  { name: 'mahi', water: ['off'], months: [4, 5, 6, 7, 8, 9], min: 74 },
  { name: 'amberjack', water: ['off'], months: [8, 9, 10, 11, 12, 1, 2, 3], regions: ['Gulf', 'Panhandle'] },
];

/** Up to three fish likely biting here now. Inshore water temperature isn't forecast well, so inshore goes by season. */
export function likelyFish(water: Water, region: Region, month: number, temp: number | null): string[] {
  const t = water === 'inshore' ? null : temp;
  const fits = (f: Fish) =>
    f.water.includes(water) &&
    (!f.regions || f.regions.includes(region)) &&
    (!f.notRegions || !f.notRegions.includes(region)) &&
    (!f.months || f.months.includes(month)) &&
    (t == null || ((f.min == null || t >= f.min - 1) && (f.max == null || t <= f.max + 1)));
  return FISH.filter(fits)
    .map((f) => f.name)
    .slice(0, 3);
}

/** Night, dawn (an hour either side of sunrise), morning, midday (11 to 3), afternoon, dusk (an hour either side of sunset). */
export function dayPart(now: number, offset: number, spot: Spot): DayPart {
  const { rise, set } = sunTimes(localMidnight(now, offset), spot.lat, spot.lon);
  if (rise == null || set == null) return 'midday';
  if (now < rise - Hour || now > set + Hour) return 'night';
  if (now < rise + Hour) return 'dawn';
  if (now > set - Hour) return 'dusk';
  const h = new Date(now + offset * 1000).getUTCHours();
  return h < 11 ? 'morning' : h < 15 ? 'midday' : 'afternoon';
}

const ang = (a: number, b: number) => {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
};
const fromNorth = (d: number | null) => d != null && ang(d, 0) <= 50;

/** Where to fish at this time of day, by water (the time of day itself is shown as the row's tag). */
function tactic(water: Water, part: DayPart, h: HourForecast, fish: string[]): string {
  const t = tacticLine(water, part, h, fish);
  const i = t.indexOf(': ');
  const body = i > 0 ? t.slice(i + 2) : t;
  return body.charAt(0).toUpperCase() + body.slice(1);
}

function tacticLine(water: Water, part: DayPart, h: HourForecast, fish: string[]): string {
  const sunny = (skyLevel(h) ?? 2) <= 1;
  const cold = h.airTemp != null && h.airTemp < 55;
  if (water === 'inshore') {
    if (cold && (part === 'dawn' || part === 'morning')) return 'Cold morning: fish deep holes and canals now, the flats once the sun warms them';
    switch (part) {
      case 'dawn':
        return 'Low light: topwater on the flats and mangrove points';
      case 'morning':
        return 'Morning: fish moving water over the flats and oyster bars';
      case 'midday':
        return sunny ? 'Bright sun: fish docks, mangrove shade and deeper edges' : 'Overcast: fish stay up on the flats longer';
      case 'afternoon':
        return 'Afternoon: sun-warmed flats and moving water';
      case 'dusk':
        return 'Evening bite: topwater and shallow edges';
      default:
        return fish.includes('snook') ? 'Night: dock lights and bridges for snook and trout' : 'Night: dock lights and bridges for trout';
    }
  }
  if (water === 'near') {
    switch (part) {
      case 'dawn':
        return 'First light: best surf and pier bite of the day';
      case 'morning':
        return 'Morning: fish the troughs and the moving tide';
      case 'midday':
        return sunny ? 'Bright midday: nearshore reefs, wrecks and passes hold fish' : 'Overcast: fish keep feeding in the surf longer';
      case 'afternoon':
        return 'Afternoon: troughs and passes on the moving tide';
      case 'dusk':
        return 'Last light: the surf and pier bite picks up';
      default:
        return 'Night: pier and bridge lights';
    }
  }
  switch (part) {
    case 'dawn':
      return 'Early run: the trolling bite is often best at first light';
    case 'morning':
      return 'Morning: troll weed lines, rips and color changes';
    case 'midday':
      return 'Midday: bottom fish wrecks and ledges, watch for birds';
    case 'afternoon':
      return 'Afternoon: the trolling bite can come back late';
    case 'dusk':
      return 'Dusk: late bite on the troll before dark';
    default:
      return 'Night: the snapper bite picks up on the bottom';
  }
}

/** Water clarity inshore and at the beach. */
function clarity(water: Water, h: HourForecast, fish: string[]): string | null {
  const w = h.wind ?? 0;
  if (water === 'inshore') {
    if (w >= 18) return 'Muddy water on open flats from the wind, fish the protected side';
    if (w >= 12) return 'Stirred-up water on open flats, clearer in the lee';
    if (w < 8 && (skyLevel(h) ?? 2) <= 1) return 'Calm and clear: fish spook easily, make long casts';
    return null;
  }
  const sea = h.waveHeight ?? 0;
  if (sea >= 3.5) return 'Rough, sandy surf: fish the first trough close in';
  if (sea >= 2) return fish.some((f) => f === 'pompano' || f === 'whiting') ? 'Some wash in the surf, which pompano and whiting like' : 'Some wash in the surf, a little murky';
  return 'Clean, clear water along the beach';
}

/** Offshore: how the ride out feels. */
function ride(h: HourForecast): string {
  const sea = Math.max(h.waveHeight ?? 0, h.swellHeight ?? 0);
  const per = h.wavePeriod ?? h.swellPeriod;
  if (sea >= 5) return 'Rough ride';
  if (sea >= 3) return per != null && per >= 9 ? 'Bumpy ride, long rollers' : 'Bumpy ride';
  if (sea >= 2) return per != null && per < 5 ? 'Choppy ride' : 'Comfortable ride';
  return 'Smooth ride';
}

function seasText(h: HourForecast) {
  const sea = Math.max(h.waveHeight ?? 0, h.swellHeight ?? 0);
  const lo = Math.floor(sea);
  const range = sea < 1 ? 'under 1 ft' : `${lo}-${lo + (sea >= 6 ? 2 : 1)} ft`;
  const per = h.wavePeriod ?? h.swellPeriod;
  return `Seas ${range}${per != null ? ` at ${Math.round(per)} s` : ''}`;
}

/** Pressure trend over the last 3 hours, and a cold front that just went through (pressure up a lot since yesterday, north wind). */
function pressure(hours: HourForecast[], i: number): string | null {
  const p = (k: number) => hours[k]?.pressure ?? null;
  const now = p(i);
  if (now == null) return null;
  const back = p(i - 3) ?? null;
  const ahead = p(i + 3) ?? null;
  const d = back != null ? now - back : ahead != null ? ahead - now : null;
  // The forecast starts at midnight, so early in the day compare with midnight instead of 24 hours back.
  const day = p(i - 24) ?? (i >= 6 ? p(0) : null);
  const inHg = (now * 0.02953).toFixed(2);
  if (day != null && now - day >= 4 && fromNorth(hours[i].windDir)) return `Rising after the front (${inHg} in): the bite is often slow, fish slower and deeper`;
  if (d == null) return null;
  if (d <= -1.5) return `Falling (${inHg} in): fish often feed hard ahead of a front`;
  if (d >= 1.5) return `Rising (${inHg} in): the bite can slow for a bit`;
  return `Steady at ${inHg} in`;
}

/** Strong or weak tides from the moon. */
function moonPull(now: number): string | null {
  const m = moonInfo(now);
  if (m.name === 'New moon' || m.name === 'Full moon' || m.soon) return `${m.name === 'Full moon' || /Full/.test(m.next) ? 'Full' : 'New'} moon: strong tides and current`;
  if (m.name === 'First quarter' || m.name === 'Last quarter') return `${m.name} moon: weak tides, less current`;
  return null;
}

export function fishRead(forecast: Forecast, index: number, spot: Spot, water: Water, now: number): FishRead | null {
  const h = forecast.hours[index];
  if (!h) return null;
  const offset = forecast.utcOffset;
  const part = dayPart(now, offset, spot);
  const month = new Date(now + offset * 1000).getUTCMonth() + 1;
  const species = likelyFish(water, spot.region, month, h.waterTemp);

  // Lead line: the tide inshore and at the beach, the ride offshore.
  let head: string;
  const tide = tideAt(forecast.tides, now);
  if (water === 'off') head = `${seasText(h)} · ${ride(h)}`;
  else if (tide) {
    const last = [...forecast.tides].reverse().find((t) => t.time <= now);
    const at = `${tide.next.type} at ${clock(tide.next.time, offset)}`;
    if (tide.next.time - now < 0.75 * Hour) head = `Slack tide · ${at}, then ${tide.rising ? 'outgoing' : 'incoming'}`;
    else if (last != null && now - last.time < 0.75 * Hour) head = `Slack tide · ${last.type} at ${clock(last.time, offset)}, now turning ${tide.rising ? 'incoming' : 'outgoing'}`;
    else head = `${tide.rising ? 'Incoming' : 'Outgoing'} tide · ${at}`;
  } else head = seasText(h);

  // Next bite time: the same moving-tide stretches as the Bite times tab.
  let bite: FishRead['bite'];
  const dayName = (t: number) =>
    localMidnight(t, offset) === localMidnight(now, offset) ? '' : `${new Date(t + offset * 1000).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })} `;
  // Offshore the tide matters less: use the solunar major and minor periods (the Moon calendar's bite times).
  if (water === 'off') {
    const today = localMidnight(now, offset);
    const sol = [...solunar(today, spot.lat, spot.lon), ...solunar(today + 24 * Hour, spot.lat, spot.lon)].find((p) => p.end > now);
    if (sol)
      bite =
        sol.start <= now
          ? { now: true, text: `${sol.kind} bite now until ${clock(sol.end, offset)}` }
          : { now: false, text: `Next ${sol.kind.toLowerCase()} bite ${dayName(sol.start)}${clock(sol.start, offset)}` };
  }
  const stretch = water === 'off' ? undefined : tideFishing(forecast, spot, now, 2)
    .flatMap((d) => d.stretches)
    .find((s) => s.end > now);
  if (stretch) {
    if (stretch.start <= now) bite = { now: true, text: `Bite time now until ${clock(stretch.end, offset)}` };
    else bite = { now: false, text: `Next bite time ${dayName(stretch.start)}${clock(stretch.start, offset)}` };
  }

  const PartTag: Record<DayPart, string> = { night: 'Night', dawn: 'Dawn', morning: 'Morning', midday: 'Midday', afternoon: 'Afternoon', dusk: 'Dusk' };
  const points: FishPoint[] = [{ tag: PartTag[part], text: tactic(water, part, h, species) }];
  if (water === 'off') {
    const atl = spot.region === 'Atlantic' || spot.region === 'Keys';
    // The Gulf Stream runs north along the southeast coast: a north wind against it stands the seas up.
    if (atl && spot.lat < 28.7 && fromNorth(h.windDir) && (h.wind ?? 0) >= 12) points.push({ tag: 'Wind', text: 'North wind against the Gulf Stream: steep, choppy seas out there' });
    else if (species.includes('sailfish') && h.windDir != null && ang(h.windDir, 45) <= 60 && (h.wind ?? 0) >= 10 && (h.wind ?? 0) <= 20)
      points.push({ tag: 'Wind', text: 'Classic sailfish wind on the reef edge' });
  } else {
    const c = clarity(water, h, species);
    if (c) points.push({ tag: 'Water', text: c });
    // Wind against the tide: the ebb runs out toward open water, the flood runs in.
    if (tide && h.windDir != null && (h.wind ?? 0) >= 10) {
      const current = tide.rising ? spot.facing + 180 : spot.facing;
      if (ang((h.windDir + 180) % 360, current) > 120) points.push({ tag: 'Wind', text: 'Against the tide: choppy in the passes and inlets' });
    }
  }
  const pr = pressure(forecast.hours, index);
  if (pr) points.push({ tag: 'Pressure', text: pr });
  if (water !== 'off') {
    const m = moonPull(now);
    if (m) points.push({ tag: 'Moon', text: m });
  }
  return { head, bite, points, species, part };
}
