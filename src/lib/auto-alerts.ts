import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';

import { requestAlertPermission } from '@/lib/alerts';
import { FreeLimits, PlanName, ShowLocal } from '@/lib/pro';
import { syncChangeAlerts } from '@/lib/push';
import { usePro } from '@/state/pro';
import { useSettings } from '@/state/settings';

/** When the "alerts for more favorites" note last showed, so it shows at most once a week. */
const MoreAlertsKey = 'saltcast.upsell.morealerts.v1';
const Week = 7 * 24 * 3600 * 1000;

/**
 * Alerts turn on by themselves: starring a spot turns on weather change alerts for favorites, and Near me
 * turns on alerts where you are. Either one asks for notifications once. Turning alerts off by hand sticks.
 */
export function useAutoAlerts() {
  const { favorites, changeAlerts, alertsOptOut, setChangeAlerts, localAlerts } = useSettings();
  const { isPro, openPaywall } = usePro();

  /**
   * Free plan: rating alerts cover the first favorite only. Starring one more shows a short note (once a week)
   * offering Saltcast Local. Safety alerts (warnings, lightning) still cover every favorite, so nothing is lost.
   */
  async function moreAlertsNote() {
    const last = Number(await AsyncStorage.getItem(MoreAlertsKey).catch(() => null)) || 0;
    if (Date.now() - last < Week) return;
    await AsyncStorage.setItem(MoreAlertsKey, String(Date.now())).catch(() => {});
    Alert.alert(
      'Alerts for this spot too?',
      `Free rating alerts cover your first favorite. Warnings and lightning alerts still cover every favorite. Get Favorable, improving and worsening alerts for all your spots with ${PlanName}.`,
      [
        { text: 'Not now', style: 'cancel' },
        { text: `See ${PlanName}`, onPress: openPaywall },
      ],
    );
  }

  /** Call before toggling the star: only adding a favorite turns alerts on. */
  async function onStar(id: string) {
    if (favorites.includes(id)) return;
    if (ShowLocal && !isPro && !alertsOptOut && favorites.length >= FreeLimits.ratingAlertSpots) {
      moreAlertsNote();
    }
    if (changeAlerts || alertsOptOut) return;
    if (!(await requestAlertPermission())) return;
    if (await syncChangeAlerts(true, []).catch(() => false)) setChangeAlerts(true);
  }

  /** After Near me found you: ask for notifications so alerts where you are can start. */
  async function onNearMe() {
    if (localAlerts) await requestAlertPermission().catch(() => false);
  }

  return { onStar, onNearMe };
}
