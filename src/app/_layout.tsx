import * as Notifications from 'expo-notifications';
import { DarkTheme, router, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import AppTabs from '@/components/app-tabs';
import { BrandSplash } from '@/components/brand-splash';
import { SafetyNotice } from '@/components/safety-notice';
import { Colors } from '@/constants/theme';
import type { ActivityId } from '@/data/activities';
import { refreshAlerts, setBackgroundAlerts } from '@/lib/alerts';
import { findHere } from '@/lib/here';
import { findNearMe } from '@/lib/near-me';
import { limitsKey, useCustomLimits } from '@/lib/custom-alerts';
import { nearestSpot, syncChangeAlerts } from '@/lib/push';
import { getSpot } from '@/data/spots';
import { Paywall } from '@/components/paywall';
import { startPurchases } from '@/lib/pro';
import { ProProvider, usePro } from '@/state/pro';
import { SettingsProvider, useSettings } from '@/state/settings';
import { SocialProvider } from '@/state/social';

SplashScreen.preventAutoHideAsync();
startPurchases();

const Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: Colors.dark.background,
    card: Colors.dark.background,
    primary: Colors.dark.accent,
    text: Colors.dark.text,
    border: Colors.dark.border,
  },
};

const hideNativeSplash = () => {
  SplashScreen.hideAsync().catch(() => {});
};

/** Phone launch screen first, then the full-screen Saltcast artwork, which fades out once settings load. */
function HideSplashWhenReady({ children }: { children: ReactNode }) {
  const { loaded } = useSettings();
  return (
    <>
      {loaded ? children : null}
      <BrandSplash ready={loaded} onShown={hideNativeSplash} />
    </>
  );
}

/** Keeps Fish on! alerts up to date (Favorable alerts come from the server), and opens the right spot when one is tapped. */
function AlertsSync() {
  const { loaded, alerts, favorites, customSpots, voiceAlerts: voiceSetting } = useSettings();
  // Spoken alert sounds are a Saltcast Pro perk. The alerts themselves are free and play the normal sound.
  const { isPro, limits } = usePro();
  const voiceAlerts = voiceSetting && isPro;
  // Free plan: Favorable alerts for the first favorite only. Saltcast Local: every favorite.
  const alertSpots = favorites.slice(0, limits.ratingAlertSpots);

  useEffect(() => {
    if (!loaded || Platform.OS === 'web') return;
    const input = { alerts, favorites: alertSpots, customSpots, voiceAlerts, biteAlerts: limits.biteTimes };
    const on = alerts.enabled && alerts.activities.length > 0 && favorites.length > 0;
    setBackgroundAlerts(on);
    const timer = setTimeout(() => refreshAlerts(input).catch(() => {}), 1500);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshAlerts(input).catch(() => {});
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, alerts, alertSpots.join('|'), customSpots, voiceAlerts, limits.biteTimes]);

  return Platform.OS === 'web' ? null : (
    <>
      <ChangeAlertsSync />
      <AlertTaps />
      <FollowMe />
    </>
  );
}

/**
 * Keeps the server's list of watched spots in step with the favorites, plus alerts where you are
 * (the phone's location, sent each time the app opens, when notifications and location are allowed).
 */
function ChangeAlertsSync() {
  const { loaded, changeAlerts, changeAlertMode, favorites, customSpots, localAlerts, activityId, voiceAlerts: voiceSetting, alerts, plannerAlerts } =
    useSettings();
  const { isPro, limits } = usePro();
  const voiceAlerts = voiceSetting && isPro;
  const ratingSpots = limits.ratingAlertSpots;
  const changes = limits.changeAlerts;
  // Favorable alerts come from the server (since 1.3.5): send the picked activities, or null when they're off.
  const fav = alerts.enabled && alerts.activities.length ? alerts.activities : null;
  // Best window planner (Saltcast Local): the morning push needs the favorites even with every other alert off.
  const plan = plannerAlerts && isPro && favorites.length > 0;
  // Your own wind and wave alerts (Saltcast Local): limits for favorites, sent with the list.
  const { limits: ownLimits } = useCustomLimits();
  const ownKey = isPro ? limitsKey(ownLimits, favorites) : '';
  const lims = ownKey ? ownLimits : null;
  const key =
    (changeAlerts || fav || plan || ownKey ? favorites.join('|') + '#' + customSpots.map((c) => c.id).join('|') + '#' + changeAlertMode + '#' + activityId : 'off') +
    (localAlerts ? '#here' : '') +
    (voiceAlerts ? '' : '#quiet') +
    '#r' + ratingSpots +
    '#fav' + (fav ? fav.join(',') : '') +
    (changeAlerts ? '#chg' : '') +
    (changes ? '' : '#nochg') +
    (plan ? '#plan' : '') +
    (ownKey ? '#own' + ownKey : '');

  useEffect(() => {
    if (!loaded || Platform.OS === 'web') return;
    const spots = favorites.map(getSpot).filter((s, i) => s.id === favorites[i]);
    const run = async () => {
      const here = localAlerts ? await findHere() : null;
      return syncChangeAlerts(changeAlerts, spots, changeAlertMode, here, activityId, voiceAlerts, ratingSpots, changes, fav, plan, lims).catch(() => false);
    };
    // Wait a moment so several quick star taps send one update.
    const timer = setTimeout(run, 2000);
    // Opening the app refreshes the list, so the server keeps a current token.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && (changeAlerts || localAlerts || fav || plan || ownKey)) run();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, key]);

  return null;
}

let lastAlertTap = 0;

/**
 * Follow me: after Near me was used, opening the app (or coming back to it) moves to where the phone is now,
 * so an old place from another trip doesn't stick. Only when location is already allowed; it never asks.
 */
function FollowMe() {
  const { loaded, followMe, setSpot, addCustomSpot } = useSettings();

  useEffect(() => {
    if (!loaded || !followMe || Platform.OS === 'web') return;
    let busy = false;
    const run = async () => {
      // A tapped alert just opened its spot: leave it there.
      if (busy || Date.now() - lastAlertTap < 2 * 60 * 1000) return;
      busy = true;
      const r = await findNearMe({ ask: false });
      busy = false;
      if (!r.ok || Date.now() - lastAlertTap < 2 * 60 * 1000) return;
      if (r.custom) addCustomSpot(r.spot);
      else setSpot(r.spot.id);
    };
    run();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    return () => sub.remove();
    // Runs when follow-me turns on and on each return to the app, not on every spot change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, followMe]);

  return null;
}

/** Opens the spot and activity of a Go alert the user tapped. Not available on web. */
function AlertTaps() {
  const { setSpot, setActivity, favorites, addCustomSpot } = useSettings();
  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    const data = response?.notification.request.content.data as
      | { spotId?: string; activityId?: ActivityId; lat?: number; lon?: number; here?: boolean; type?: string }
      | undefined;
    // An alert where you are: open the forecast where the phone is now.
    if (data?.here && !data.spotId) {
      lastAlertTap = Date.now();
      router.navigate('/');
      findNearMe({ ask: false }).then((r) => {
        if (!r.ok) return;
        if (r.custom) addCustomSpot(r.spot);
        else setSpot(r.spot.id);
      });
      return;
    }
    // Weather change alerts from the server carry a position; open the favorite there.
    const near =
      !data?.spotId && typeof data?.lat === 'number' && typeof data?.lon === 'number'
        ? nearestSpot(favorites.map(getSpot), data.lat, data.lon)
        : undefined;
    const spotId = data?.spotId ?? near?.id;
    if (!spotId) return;
    lastAlertTap = Date.now();
    setSpot(spotId);
    if (data?.activityId) setActivity(data.activityId);
    // The morning Best window planner opens Best windows at its top spot.
    router.navigate(data?.type === 'planner' ? '/best-times' : '/');
    // Only react to a new tap, not to settings changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [response]);

  return null;
}

export default function RootLayout() {
  return (
    <ThemeProvider value={Theme}>
      <StatusBar style="light" />
      <SettingsProvider>
        <ProProvider>
          <SocialProvider>
            <HideSplashWhenReady>
              <AlertsSync />
              <SafetyNotice />
              <AppTabs />
              <Paywall />
            </HideSplashWhenReady>
          </SocialProvider>
        </ProProvider>
      </SettingsProvider>
    </ThemeProvider>
  );
}
