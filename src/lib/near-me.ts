import * as Location from 'expo-location';

import { makeCustomSpot, Spots, type Spot } from '@/data/spots';

const milesBetween = (a: number, b: number, c: number, d: number) => {
  const t = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(t(c - a) / 2) ** 2 + Math.cos(t(a)) * Math.cos(t(c)) * Math.sin(t(d - b) / 2) ** 2;
  return 2 * 3959 * Math.asin(Math.sqrt(h));
};

export type NearMe =
  | { ok: true; spot: Spot; custom: boolean; miles: number; nearest: Spot }
  | { ok: false; reason: 'denied' | 'unavailable' };

// Florida town list shared with the website: [name, lat, lon]. Loaded once, only when Near me needs a name.
type Town = [string, number, number];
let towns: Town[] | null = null;
async function loadTowns(): Promise<Town[]> {
  if (towns) return towns;
  const r = await fetch('https://saltcastflorida.com/fl-places.json');
  const j = (await r.json()) as Town[];
  if (Array.isArray(j) && j.length) towns = j;
  return j;
}

// On the water, a beach town reads better than an inland neighborhood that is a hair closer
// (off Indian Rocks Beach, not "Harbor Bluffs"): a beach/shore/key/island name wins within 2 mi of the closest name.
const Coast = /\b(Beach|Shores?|Keys?|Island|Isle|Pass|Inlet|Sands|Cay|Cayo)\b/i;

/** Name of the nearest Florida town (same rule as the website), or null when none is within 6 mi. */
export async function placeName(lat: number, lon: number): Promise<string | null> {
  try {
    const list = await loadTowns();
    let best: string | null = null;
    let bd = Infinity;
    let coast: string | null = null;
    let cd = Infinity;
    for (const [n, a, b] of list) {
      const d = milesBetween(lat, lon, a, b);
      if (d < bd) {
        bd = d;
        best = n;
      }
      if (Coast.test(n) && d < cd) {
        cd = d;
        coast = n;
      }
    }
    if (coast && cd <= 6 && cd - bd <= 2) return coast;
    return bd <= 6 ? best : null;
  } catch {
    return null;
  }
}

/**
 * Finds where the phone is. Within 2 miles of a Saltcast spot, that spot is used; elsewhere in Florida
 * a place is made at the phone's position, named after the nearest town (beach towns first), like the website.
 * The id carries the rounded position, so a starred place from another day stays as it is, and coming back
 * to the same place refreshes it. `ask: false` never shows the permission prompt (used when the app opens).
 * The position is only used on the phone and for the forecast lookup.
 */
export async function findNearMe({ ask = true }: { ask?: boolean } = {}): Promise<NearMe> {
  try {
    const perm = ask ? await Location.requestForegroundPermissionsAsync() : await Location.getForegroundPermissionsAsync();
    if (!perm.granted) return { ok: false, reason: 'denied' };
    const pos =
      (await Location.getLastKnownPositionAsync({ maxAge: 2 * 60 * 1000 })) ??
      (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    const { latitude, longitude } = pos.coords;
    let nearest = Spots[0];
    let miles = Infinity;
    for (const s of Spots) {
      const d = milesBetween(latitude, longitude, s.lat, s.lon);
      if (d < miles) {
        miles = d;
        nearest = s;
      }
    }
    const inFlorida = latitude > 24 && latitude < 31.2 && longitude > -87.8 && longitude < -79.8;
    if (miles <= 2 || !inFlorida) return { ok: true, spot: nearest, custom: false, miles, nearest };
    const lat = +latitude.toFixed(2);
    const lon = +longitude.toFixed(2);
    const name = (await placeName(latitude, longitude)) ?? (miles < 15 ? nearest.name : 'Near you');
    const made = makeCustomSpot({ id: 0, name, latitude: lat, longitude: lon });
    const spot: Spot = { ...made, id: `near-${Math.round(Math.abs(lat) * 100)}-${Math.round(Math.abs(lon) * 100)}` };
    return { ok: true, spot, custom: true, miles, nearest };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}
