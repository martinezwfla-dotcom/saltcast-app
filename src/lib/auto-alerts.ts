import { requestAlertPermission } from '@/lib/alerts';
import { syncChangeAlerts } from '@/lib/push';
import { useSettings } from '@/state/settings';

/**
 * Alerts turn on by themselves: starring a spot turns on weather change alerts for favorites, and Near me
 * turns on alerts where you are. Either one asks for notifications once. Turning alerts off by hand sticks.
 */
export function useAutoAlerts() {
  const { favorites, changeAlerts, alertsOptOut, setChangeAlerts, localAlerts } = useSettings();

  /** Call before toggling the star: only adding a favorite turns alerts on. */
  async function onStar(id: string) {
    if (favorites.includes(id) || changeAlerts || alertsOptOut) return;
    if (!(await requestAlertPermission())) return;
    if (await syncChangeAlerts(true, []).catch(() => false)) setChangeAlerts(true);
  }

  /** After Near me found you: ask for notifications so alerts where you are can start. */
  async function onNearMe() {
    if (localAlerts) await requestAlertPermission().catch(() => false);
  }

  return { onStar, onNearMe };
}
