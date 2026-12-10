import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import type { ActivityId } from '@/data/activities';

/**
 * Your own wind and wave alerts (Saltcast Local, 1.3.5). Per favorite spot, the member sets the wind, seas, tide and
 * time of day they go out in. The Saltcast server checks the next 12 hours every 15 minutes, day and night (plus what
 * nearby stations measure right now), and sends "Improving in <spot>: within your limits" when 2 hours in a row meet
 * every limit (server: .server/lib/custom.mjs). Kept on the phone and sent with the alert list (lib/push.ts).
 */
export type TideLimit = 'any' | 'rising' | 'falling';
export type TimeLimit = 'any' | 'day' | 'am' | 'pm';
export type CustomLimit = {
  on: boolean;
  /** Wind up to (kt). */
  wmax: number;
  /** Wind at least (kt), 0 = no minimum. */
  wmin: number;
  /** Seas up to (ft), 0 = any. */
  smax: number;
  /** Seas at least (ft), 0 = no minimum. */
  smin: number;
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

/** A starting point that fits the activity (the user's calm-water rule is under 15 kt and 1.5 ft for Favorable). */
export function defaultLimit(activityId: ActivityId): CustomLimit {
  const base: CustomLimit = { on: true, wmax: 12, wmin: 0, smax: 2, smin: 0, tide: 'any', win: 'day', end: true };
  if (activityId === 'paddling') return { ...base, wmax: 10, smax: 1.5 };
  if (activityId === 'sailing') return { ...base, wmax: 20, wmin: 10, smax: 3 };
  if (activityId === 'surfing') return { ...base, wmax: 10, smax: 0, smin: 3 };
  if (activityId === 'diving') return { ...base, wmax: 10, smax: 1.5 };
  return base;
}

/** Short summary, e.g. "Wind up to 12 kt · seas up to 2 ft · rising tide · daylight". */
export function limitSummary(l: CustomLimit) {
  const p = [l.wmin ? `Wind ${l.wmin} to ${l.wmax} kt` : `Wind up to ${l.wmax} kt`];
  if (l.smax || l.smin) p.push(l.smin && l.smax ? `seas ${l.smin} to ${l.smax} ft` : l.smax ? `seas up to ${l.smax} ft` : `seas at least ${l.smin} ft`);
  if (l.tide !== 'any') p.push(`${l.tide} tide`);
  if (l.win !== 'any') p.push(TimeChoices.find((t) => t.value === l.win)!.label.toLowerCase());
  return p.join(' · ');
}

/** What the server gets for one spot. */
export function serverLimit(l: CustomLimit) {
  return { wmax: l.wmax, wmin: l.wmin, smax: l.smax, smin: l.smin, tide: l.tide, win: l.win, end: l.end };
}

// ---------- Saved on the phone (own key, so the main settings file stays as it is) ----------
const StorageKey = 'saltcast.customLimits.v1';
type Store = { loaded: boolean; limits: Record<string, CustomLimit> };
let store: Store = { loaded: false, limits: {} };
const listeners = new Set<() => void>();
let loading = false;

function emit(next: Store) {
  store = next;
  listeners.forEach((f) => f());
}
function load() {
  if (loading) return;
  loading = true;
  AsyncStorage.getItem(StorageKey)
    .then((v) => emit({ loaded: true, limits: v ? (JSON.parse(v) as Record<string, CustomLimit>) : {} }))
    .catch(() => emit({ loaded: true, limits: {} }));
}
function subscribe(f: () => void) {
  listeners.add(f);
  load();
  return () => listeners.delete(f);
}

export function setCustomLimit(spotId: string, l: CustomLimit | null) {
  const limits = { ...store.limits };
  if (l) limits[spotId] = l;
  else delete limits[spotId];
  emit({ loaded: true, limits });
  AsyncStorage.setItem(StorageKey, JSON.stringify(limits)).catch(() => {});
}

/** The saved limits by spot id. */
export function useCustomLimits() {
  return useSyncExternalStore(subscribe, () => store, () => store);
}

/** Spot ids with limits switched on, sorted, for noticing changes (e.g. "jup:12,0,2,0,any,day,1|..."). */
export function limitsKey(limits: Record<string, CustomLimit>, spotIds: string[]) {
  return spotIds
    .filter((id) => limits[id]?.on)
    .map((id) => {
      const l = limits[id];
      return `${id}:${l.wmax},${l.wmin},${l.smax},${l.smin},${l.tide},${l.win},${l.end ? 1 : 0}`;
    })
    .join('|');
}
