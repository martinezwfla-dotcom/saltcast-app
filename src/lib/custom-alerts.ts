import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import type { ActivityId } from '@/data/activities';

/**
 * Your own wind and wave alerts (Saltcast Local, 1.3.5). Per favorite spot, the member sets the wind, seas, tide and
 * time of day they go out in. The Saltcast server checks the next 12 hours every 15 minutes, day and night (plus what
 * nearby stations measure right now), and sends "Improving in <spot>: within your limits" when 2 hours in a row meet
 * every limit (server: .server/lib/custom.mjs). Kept on the phone and sent with the alert list (lib/push.ts).
 * Each alert is for one activity (user, 2026-12-10), so one spot can have, say, a surfing alert (seas at least 3 ft)
 * and a fishing alert (seas up to 2 ft). The push names it: "Surf's up! New Smyrna Beach is within your surfing limits".
 */
export type TideLimit = 'any' | 'rising' | 'falling';
export type TimeLimit = 'any' | 'day' | 'am' | 'pm';
export type CustomLimit = {
  /** The activity this alert is for. */
  act: ActivityId;
  on: boolean;
  /** Wind up to (kt). */
  wmax: number;
  /** Wind at least (kt), 0 = no minimum. */
  wmin: number;
  /** Seas up to (ft), 0 = any. */
  smax: number;
  /** Seas at least (ft), 0 = no minimum. */
  smin: number;
  /** Wave period at least (seconds between waves), 0 = any. Longer period = cleaner, more powerful waves. */
  pmin: number;
  tide: TideLimit;
  win: TimeLimit;
  /** Also say when a window we sent is called off early. */
  end: boolean;
};

export const TideChoices: { value: TideLimit; label: string }[] = [
  { value: 'any', label: 'Any tide' },
  { value: 'rising', label: 'Rising' },
  { value: 'falling', label: 'Falling' },
];
export const TimeChoices: { value: TimeLimit; label: string }[] = [
  { value: 'any', label: 'Any time' },
  { value: 'day', label: 'Daylight' },
  { value: 'am', label: 'Morning' },
  { value: 'pm', label: 'Afternoon' },
];

/**
 * A starting point that fits the activity (the user's calm-water rule is under 15 kt and 1.5 ft for Favorable).
 * Surfing starts at the surf rules' "surfable" period: 7 s on the Atlantic, 5 s on the Gulf and Panhandle
 * (beaches facing 170 degrees or more), where swell is shorter.
 */
export function defaultLimit(activityId: ActivityId, facing?: number): CustomLimit {
  const base: CustomLimit = { act: activityId, on: true, wmax: 12, wmin: 0, smax: 2, smin: 0, pmin: 0, tide: 'any', win: 'day', end: true };
  if (activityId === 'paddling') return { ...base, wmax: 10, smax: 1.5 };
  if (activityId === 'sailing') return { ...base, wmax: 20, wmin: 10, smax: 3 };
  if (activityId === 'surfing') return { ...base, wmax: 10, smax: 0, smin: 3, pmin: facing != null && facing >= 170 ? 5 : 7 };
  if (activityId === 'diving') return { ...base, wmax: 10, smax: 1.5 };
  return base;
}

/** Short summary, e.g. "Wind up to 12 kt · seas up to 2 ft · rising tide · daylight". */
export function limitSummary(l: CustomLimit) {
  const p = [l.wmin ? `Wind ${l.wmin} to ${l.wmax} kt` : `Wind up to ${l.wmax} kt`];
  if (l.smax || l.smin) p.push(l.smin && l.smax ? `seas ${l.smin} to ${l.smax} ft` : l.smax ? `seas up to ${l.smax} ft` : `seas at least ${l.smin} ft`);
  if (l.pmin) p.push(`period ${l.pmin} s+`);
  if (l.tide !== 'any') p.push(`${l.tide} tide`);
  if (l.win !== 'any') p.push(TimeChoices.find((t) => t.value === l.win)!.label.toLowerCase());
  return p.join(' · ');
}

/** What the server gets for one spot. */
export function serverLimit(l: CustomLimit) {
  return { act: l.act, wmax: l.wmax, wmin: l.wmin, smax: l.smax, smin: l.smin, pmin: l.pmin ?? 0, tide: l.tide, win: l.win, end: l.end };
}

// ---------- Saved on the phone (own key, so the main settings file stays as it is) ----------
// v2: a list per spot, one per activity. v1 (first TestFlight build) held one alert per spot with no activity.
const StorageKey = 'saltcast.customLimits.v2';
const OldKey = 'saltcast.customLimits.v1';
type Limits = Record<string, CustomLimit[]>;
type Store = { loaded: boolean; limits: Limits };
let store: Store = { loaded: false, limits: {} };
const listeners = new Set<() => void>();
let loading = false;

function emit(next: Store) {
  store = next;
  listeners.forEach((f) => f());
}
/** A v1 alert gets the activity its limits look like: waves wanted = surfing, breeze wanted = sailing, else fishing. */
function fromV1(v: string): Limits {
  const old = JSON.parse(v) as Record<string, Omit<CustomLimit, 'act'>>;
  const out: Limits = {};
  for (const [id, l] of Object.entries(old)) out[id] = [{ ...l, pmin: 0, act: l.smin ? 'surfing' : l.wmin ? 'sailing' : 'fishing' }];
  return out;
}
function load() {
  if (loading) return;
  loading = true;
  (async () => {
    const v = await AsyncStorage.getItem(StorageKey);
    if (v) return JSON.parse(v) as Limits;
    const old = await AsyncStorage.getItem(OldKey);
    return old ? fromV1(old) : {};
  })()
    .then((limits) => emit({ loaded: true, limits }))
    .catch(() => emit({ loaded: true, limits: {} }));
}
function subscribe(f: () => void) {
  listeners.add(f);
  load();
  return () => listeners.delete(f);
}

function save(limits: Limits) {
  emit({ loaded: true, limits });
  AsyncStorage.setItem(StorageKey, JSON.stringify(limits)).catch(() => {});
}

/** Adds or replaces the spot's alert for l.act. */
export function setCustomLimit(spotId: string, l: CustomLimit) {
  const list = store.limits[spotId] ?? [];
  const i = list.findIndex((x) => x.act === l.act);
  save({ ...store.limits, [spotId]: i < 0 ? [...list, l] : list.map((x, j) => (j === i ? l : x)) });
}

export function removeCustomLimit(spotId: string, act: ActivityId) {
  const list = (store.limits[spotId] ?? []).filter((x) => x.act !== act);
  const limits = { ...store.limits };
  if (list.length) limits[spotId] = list;
  else delete limits[spotId];
  save(limits);
}

/** The saved alerts by spot id. */
export function useCustomLimits() {
  return useSyncExternalStore(subscribe, () => store, () => store);
}

/** The alerts switched on, for noticing changes (e.g. "jup:surfing:10,0,0,3,any,day,1|..."). */
export function limitsKey(limits: Limits, spotIds: string[]) {
  return spotIds
    .flatMap((id) =>
      (limits[id] ?? [])
        .filter((l) => l.on)
        .map((l) => `${id}:${l.act}:${l.wmax},${l.wmin},${l.smax},${l.smin},${l.pmin ?? 0},${l.tide},${l.win},${l.end ? 1 : 0}`),
    )
    .join('|');
}
