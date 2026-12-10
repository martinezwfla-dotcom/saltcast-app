import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { type ActivityId } from '@/data/activities';
import { getSpot, setCustomSpots, type Spot } from '@/data/spots';
import { fetchForecast } from '@/lib/forecast';
import { clock } from '@/lib/format';
import { limitsFor, loadProActive } from '@/lib/pro';
import { tideFishing } from '@/lib/tide-fishing';

/**
 * Favorable alerts settings. Since 1.3.5 (2026-12-10) the Saltcast server sends Favorable alerts ("Lines in!",
 * "Surf's up!") around the clock, the moment a favorite turns Favorable (lib/push.ts sends the chosen activities).
 * The phone no longer schedules them, so they don't go stale or need the app opened. What still runs here is
 * "Fish on!" (the day's best bite, from the tide times, a Saltcast Local perk).
 */

export type AlertSettings = { enabled: boolean; activities: ActivityId[] };

export const DefaultAlerts: AlertSettings = { enabled: false, activities: [] };

/** What the alert check needs from the saved settings. voiceAlerts false (or no Pro) plays the normal iPhone sound. */
export type AlertInput = { alerts: AlertSettings; favorites: string[]; customSpots: Spot[]; voiceAlerts?: boolean; biteAlerts?: boolean };

/** "Fish on!": the day's best bite (moving tide, Favorable) is starting. A separate alert from "Lines in!". */
const FishOnSound = 'fish-on.wav';
const BiteIdPrefix = 'bite-';

const TaskName = 'saltcast-go-alerts';
/** Keys of alerts already scheduled, with the time each one fires, so the same window isn't announced twice. */
const SentKey = 'saltcast.alerts.sent.v1';
/** Favorable alerts the phone used to schedule itself (before 1.3.5): cleared so they don't double up with the server's. */
const IdPrefix = 'go-';

const Hour = 3600 * 1000;

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

type Sent = Record<string, number>;

async function readSent(): Promise<Sent> {
  try {
    return JSON.parse((await AsyncStorage.getItem(SentKey)) ?? '{}') as Sent;
  } catch {
    return {};
  }
}

/** Clears the old on-phone Favorable alerts and reschedules Fish on! from the latest forecast. */
export async function refreshAlerts(input: AlertInput, now = Date.now()) {
  if (Platform.OS === 'web') return;
  setCustomSpots(input.customSpots);

  // Clear alerts that haven't fired yet: old Favorable ones for good, Fish on! is rebuilt from the latest forecast.
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.identifier.startsWith(IdPrefix) || n.identifier.startsWith(BiteIdPrefix))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );

  const sent = await readSent();
  // Forget alerts more than three days old.
  for (const k of Object.keys(sent)) if (sent[k] < now - 72 * Hour) delete sent[k];
  // Alerts scheduled earlier that haven't fired yet were just cancelled, so they can be scheduled again.
  for (const k of Object.keys(sent)) if (sent[k] > now) delete sent[k];

  const { alerts, favorites } = input;
  // Only Fish on! is scheduled here now: nothing to do unless fishing is picked and Bite times are on.
  if (!alerts.enabled || !alerts.activities.includes('fishing') || input.biteAlerts === false || !favorites.length) {
    await AsyncStorage.setItem(SentKey, JSON.stringify(sent));
    return;
  }

  for (const spotId of favorites) {
    const spot = getSpot(spotId);
    if (spot.id !== spotId) continue;
    let forecast;
    try {
      forecast = await fetchForecast(spot);
    } catch {
      continue;
    }
    // Fish on!: when the day's best moving-tide stretch (Bite times) is Favorable, an alert as it starts.
    // Bite times are a Saltcast Local feature, so Fish on! is too.
    {
      for (const day of tideFishing(forecast, spot, now)) {
        const s = day.stretches.find((x) => x.best && x.verdict === 'go');
        if (!s || s.start <= now) continue;
        const key = `${spot.id}|bite|${new Date(s.start + forecast.utcOffset * 1000).toISOString().slice(0, 10)}`;
        if (sent[key]) continue;
        const at = Math.max(s.start, now + 5000);
        await Notifications.scheduleNotificationAsync({
          identifier: `${BiteIdPrefix}${key}`,
          content: {
            title: `Fish on! Best bite at ${spot.name}`,
            body: `${s.prime ? s.prime + ', ' : ''}${s.direction.toLowerCase()} tide until ${clock(s.end, forecast.utcOffset)}. Conditions are Favorable. Check conditions before you head out.`,
            data: { spotId: spot.id, activityId: 'fishing' },
            sound: input.voiceAlerts === false ? 'default' : FishOnSound,
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at) },
        });
        sent[key] = at;
      }
    }
  }
  await AsyncStorage.setItem(SentKey, JSON.stringify(sent));
}

/** Asks for permission to show notifications. Returns true when allowed. */
export async function requestAlertPermission() {
  if (Platform.OS === 'web') return false;
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

/** Turns the background check on or off. iOS decides exactly when it runs, usually a few times a day. */
export async function setBackgroundAlerts(on: boolean) {
  if (Platform.OS === 'web') return;
  try {
    const registered = await TaskManager.isTaskRegisteredAsync(TaskName);
    if (on && !registered) await BackgroundTask.registerTaskAsync(TaskName, { minimumInterval: 3 * 60 });
    if (!on && registered) await BackgroundTask.unregisterTaskAsync(TaskName);
  } catch {
    // Background checks aren't available; alerts still refresh whenever the app opens.
  }
}

/** Settings are saved under this key by the settings provider. */
export const SettingsStorageKey = 'saltcast.settings.v1';

if (Platform.OS !== 'web') {
  TaskManager.defineTask(TaskName, async () => {
    try {
      const raw = await AsyncStorage.getItem(SettingsStorageKey);
      if (!raw) return BackgroundTask.BackgroundTaskResult.Success;
      const s = JSON.parse(raw) as Partial<AlertInput>;
      const pro = await loadProActive();
      await refreshAlerts({
        alerts: s.alerts ?? DefaultAlerts,
        // Free plan: Favorable alerts for the first favorite only.
        favorites: (Array.isArray(s.favorites) ? s.favorites : []).slice(0, limitsFor(pro).ratingAlertSpots),
        customSpots: Array.isArray(s.customSpots) ? s.customSpots : [],
        // Spoken sounds are a Saltcast Local perk; everyone else gets the normal iPhone sound.
        voiceAlerts: (s as { voiceAlerts?: boolean }).voiceAlerts !== false && pro,
        biteAlerts: limitsFor(pro).biteTimes,
      });
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}
