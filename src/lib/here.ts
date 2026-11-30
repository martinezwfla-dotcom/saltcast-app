import * as Location from 'expo-location';

import { placeName } from '@/lib/near-me';
import type { Here } from '@/lib/push';

/**
 * Where the phone is, for alerts where you are. Only when location is already allowed: it never asks.
 * Rounded to about half a mile and named after the nearest town (beach towns first). Florida only.
 */
export async function findHere(): Promise<Here | null> {
  try {
    const perm = await Location.getForegroundPermissionsAsync();
    if (!perm.granted) return null;
    const pos =
      (await Location.getLastKnownPositionAsync({ maxAge: 10 * 60 * 1000 })) ??
      (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    const lat = Math.round(pos.coords.latitude * 100) / 100;
    const lon = Math.round(pos.coords.longitude * 100) / 100;
    if (lat < 24 || lat > 31.2 || lon < -87.8 || lon > -79.8) return null;
    const name = (await placeName(lat, lon)) ?? 'your location';
    return { name, lat, lon };
  } catch {
    return null;
  }
}
