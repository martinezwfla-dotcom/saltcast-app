import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { isSurfSpot, type Spot } from '@/data/spots';
import { serverLimit, type CustomLimit } from '@/lib/custom-alerts';

/**
 * Server alerts. The Saltcast server checks each followed spot every 15 minutes, day and night, and sends a push
 * when the weather is improving, worsening or turns severe, and (since 1.3.5) when it turns Favorable for the
 * activities picked under Favorable alerts. The server only gets the push token and the favorite spots' names
 * and positions.
 */
const Endpoint = 'https://saltcastflorida.com/api/subscribe';

/** all = every change, fav = only when it turns Favorable (plus warnings), severe = warnings only. */
export type ChangeAlertMode = 'all' | 'fav' | 'severe';
/**
 * What the server is told per spot. Free plan (no improving/worsening alerts): weather = rain coming + warnings,
 * weatherfav = that plus "turned Favorable" for the first favorite.
 */
type ServerMode = ChangeAlertMode | 'weather' | 'weatherfav' | 'none';

/** The free plan's version of a chosen mode: the first favorite keeps Favorable alerts, rain and warnings stay free. */
function freeMode(mode: ChangeAlertMode, rated: boolean): ServerMode {
  if (mode === 'severe') return 'severe';
  if (mode === 'fav') return rated ? 'fav' : 'severe';
  return rated ? 'weatherfav' : 'weather';
}

export const ChangeAlertModes: { value: ChangeAlertMode; label: string; desc: string }[] = [
  { value: 'all', label: 'Every change', desc: 'Rain coming, improving, worsening or severe weather.' },
  { value: 'fav', label: 'Only Favorable', desc: 'When it turns Favorable, plus NWS warnings.' },
  { value: 'severe', label: 'Warnings only', desc: 'NWS marine and severe weather warnings.' },
];

async function pushToken() {
  if (Platform.OS === 'web' || !Device.isDevice) return null;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return null;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  const t = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  return t.data;
}

/** The phone's own place for alerts where you are, rounded to about half a mile. */
export type Here = { name: string; lat: number; lon: number };

/**
 * Tells the server which spots to watch. An empty list (`enabled` false and no `here`) stops the alerts.
 * `here` adds alerts where you are: rain coming, lightning and warnings at the phone's location.
 * `act` picks the rating rule (surfing, sailing or calm water) and the wording when a spot turns Favorable.
 * `voice` false turns off the spoken alert sounds ("Surf's up!", the warning horn).
 * `ratingSpots`: how many favorites (in order) get rating alerts; the rest get warnings only
 * (free plan: 1, Saltcast Local: all). Safety warnings and lightning go to every spot either way.
 * `fav`: activities for Favorable alerts ("Lines in!", "Surf's up!") on those rating spots, or null when they're off.
 * With weather change alerts off (`enabled` false) the spots are still sent for Favorable alerts alone.
 * `plan`: Saltcast Local's Best window planner, a push each morning around 6 AM naming the best window this week at
 * the favorites (server: functions/planner.mjs). The favorites are sent for it even with every other alert off.
 * `lims`: Saltcast Local's own wind and wave alerts, a list per spot id (one per activity) (lib/custom-alerts.ts), with the spot's NOAA tide
 * station for the tide limit. Spots with limits are sent even with every other alert off.
 */
export async function syncChangeAlerts(
  enabled: boolean,
  spots: Spot[],
  mode: ChangeAlertMode = 'all',
  here: Here | null = null,
  act?: string,
  voice = true,
  ratingSpots = Infinity,
  changes = true,
  fav: string[] | null = null,
  plan = false,
  lims: Record<string, CustomLimit[]> | null = null,
) {
  const token = await pushToken();
  if (!token) return false;
  // surf: false tells the server it isn't a surf spot, so surfers get no rating alerts there (weather alerts still go).
  const favOn = !!fav && fav.length > 0;
  type Entry = { name: string; lat: number; lon: number; faces?: number; surf?: boolean; mode?: ServerMode; here?: boolean; go?: boolean; lims?: object[]; tst?: string; tsb?: string };
  const limOn = !!lims && spots.some((s) => lims[s.id]?.some((l) => l.on));
  const own = (s: Spot) => {
    const on = (lims?.[s.id] ?? []).filter((l) => l.on);
    if (!on.length) return {};
    return { lims: on.map(serverLimit), ...(on.some((l) => l.tide !== 'any') ? { tst: s.tideStation.id, ...(s.tideStation.backup ? { tsb: s.tideStation.backup.id } : {}) } : {}) };
  };
  const list: Entry[] = enabled || favOn || plan || limOn
    ? spots.slice(0, 29).map((s, i) => ({
        name: s.name,
        lat: s.lat,
        lon: s.lon,
        faces: s.facing,
        ...(isSurfSpot(s) ? {} : { surf: false }),
        mode: !enabled ? 'none' : changes ? (i < ratingSpots ? mode : 'severe') : freeMode(mode, i < ratingSpots),
        ...(favOn && i < ratingSpots ? { go: true } : {}),
        ...own(s),
      }))
    : [];
  if (here) list.push({ ...here, here: true });
  // voice false: the server sends these with the normal iPhone sound instead of the spoken clips.
  // fav is always sent (empty when off), so the server takes Favorable alerts from it, not from the mode.
  const body = { kind: 'expo', token, spots: list, act, fav: favOn ? fav : [], ...(plan ? { plan: true } : {}), ...(voice ? {} : { voice: false }) };
  const r = await fetch(Endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return r.ok;
}

/** The favorite spot nearest a position, for opening the right spot when a server alert is tapped. */
export function nearestSpot(spots: Spot[], lat: number, lon: number) {
  let best: Spot | undefined;
  let bd = Infinity;
  for (const s of spots) {
    const d = (s.lat - lat) ** 2 + ((s.lon - lon) * Math.cos((lat * Math.PI) / 180)) ** 2;
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return bd < 0.05 ? best : undefined;
}
